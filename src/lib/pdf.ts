// PDF loading, all in-browser: pdf.js draws the pages and document-kit reads the form fields.
// The legacy build is the one pdf.js supports on its documented minimum browsers
// (the modern build targets only the latest releases). The worker passed in
// `workerSrc` must come from the same pdfjs-dist version.
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { readPdfForm, type PdfFormField } from "../../vendor/document-kit/index.mjs";
import type { FieldWidget, PageInfo, ParsedPdf } from "./types";

export interface ParseOptions {
  /** Rasterization scale for the background image. 2 ≈ 144 DPI, crisp for print without bloating the .docx. */
  renderScale?: number;
  /** Public URL for pdf.js' module worker. Required when the host has not configured pdf.js globally. */
  workerSrc?: string;
  /** Optional public URL for pdf.js standard fonts (must end with a slash). */
  standardFontDataUrl?: string;
  /**
   * Optional public URL for pdf.js' wasm decoders (JBIG2, JPEG 2000, ICC colour
   * management), i.e. the contents of `pdfjs-dist/wasm/` (must end with a slash).
   */
  wasmUrl?: string;
  onProgress?: (msg: string) => void;
}

/**
 * Parse a PDF: render every page to a PNG and extract every form widget.
 * `raw` is kept intact (pdf.js is handed a copy) so pdf-lib can fill the real AcroForm later.
 */
export async function parsePdf(
  raw: ArrayBuffer,
  fileName: string,
  opts: ParseOptions = {},
): Promise<ParsedPdf> {
  const renderScale = opts.renderScale ?? 2;
  const report = opts.onProgress ?? (() => {});

  if (opts.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = opts.workerSrc;
  }
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    throw new Error(
      "pdf.js worker is not configured. Pass ParseOptions.workerSrc or set GlobalWorkerOptions.workerSrc before parsing.",
    );
  }

  // pdf.js detaches the buffer it is given; hand it a copy and keep `raw` pristine.
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(raw.slice(0)),
    useSystemFonts: true,
    ...(opts.standardFontDataUrl ? { standardFontDataUrl: opts.standardFontDataUrl } : {}),
    ...(opts.wasmUrl ? { wasmUrl: opts.wasmUrl } : {}),
  });
  try {
    const pages = await drawPages(await loadingTask.promise, renderScale, report);
    const widgets = readWidgets(new Uint8Array(raw));
    report("Done.");
    return { fileName, pages, widgets, raw };
  } finally {
    // Releases the document and its worker; everything returned above is plain data.
    await loadingTask.destroy();
  }
}

/** Rasterize every page to a PNG data URL (the Word background). */
async function drawPages(
  doc: pdfjsLib.PDFDocumentProxy,
  renderScale: number,
  report: (msg: string) => void,
): Promise<PageInfo[]> {
  const pages: PageInfo[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    report(`Rendering page ${p} of ${doc.numPages}…`);
    const page = await doc.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 }); // points, top-left origin, rotation applied

    const renderViewport = page.getViewport({ scale: renderScale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(renderViewport.width);
    canvas.height = Math.ceil(renderViewport.height);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not get a 2D canvas context.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, viewport: renderViewport }).promise;
    const pngDataUrl = canvas.toDataURL("image/png");

    pages.push({
      index: p - 1,
      widthPt: baseViewport.width,
      heightPt: baseViewport.height,
      rotation: page.rotate,
      pngDataUrl,
      pngWidthPx: canvas.width,
      pngHeightPx: canvas.height,
    });
  }

  return pages;
}

/** Every form control the PDF shows, page by page. Push buttons and signature fields carry no fillable value. */
export function readWidgets(pdf: Uint8Array): FieldWidget[] {
  const { fields, listed } = readPdfForm(pdf);
  const fieldIndex = new Map(listed.flatMap(({ places }) => places.map(({ id }, index) => [id, index] as const)));
  return fields
    .filter((field) => !field.hidden)
    .map((field) => ({ ...toWidget(field), fieldIndex: fieldIndex.get(field.id) }));
}

function toWidget(field: PdfFormField): FieldWidget {
  const common = {
    id: field.id,
    page: field.page,
    name: field.name,
    rect: { x: field.x, y: field.y, w: field.width, h: field.height },
    readOnly: field.readOnly,
  };
  switch (field.kind) {
    case "text":
      return {
        ...common,
        kind: "text",
        multiline: field.multiline ?? false,
        comb: field.comb ?? false,
        maxLen: field.maxLength,
        align: field.align ?? "left",
        defaultText: field.value,
      };
    case "dropdown": {
      const options = field.options ?? [];
      const [chosen] = field.selected ?? [];
      return {
        ...common,
        kind: "dropdown",
        options: options.map((option) => option.label),
        // The editor and the filled PDF both go by what the person sees.
        defaultText: options.find((option) => option.value === chosen)?.label ?? chosen,
      };
    }
    default:
      return {
        ...common,
        kind: field.kind,
        exportValue: field.onValue ?? (field.kind === "radio" ? "On" : "Yes"),
        defaultChecked: field.checked ?? false,
      };
  }
}
