// Build a .docx that reproduces the PDF's fixed layout. document-kit makes the
// document: one page picture behind an absolutely-positioned text frame per
// field, so nothing can reflow and the values print exactly where the fields are.
import {
  pdfFormDocument,
  pdfFormIssues,
  writeDocx,
  type Document,
  type PdfFormAnswer,
  type PdfFormField,
  type PdfFormIssue,
} from "../../vendor/document-kit/index.mjs";
import type { DocxOverlayValue, DocxOverlayValues, FieldWidget, ParsedPdf } from "./types";

export interface DocxOptions {
  /** Word font used for filled text (Helvetica ≈ Arial). */
  fieldFont?: string;
  /** Draw a light outline around every field so blanks are easy to click in Word. */
  outlineFields?: boolean;
  /** Glyph dropped into a checked box. */
  checkGlyph?: string;
}

/** An answer that may not be readable where it goes: longer than its box, or than its field takes. */
export type AnswerIssue = PdfFormIssue;

const FIELD_FONT = "Arial";
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Assemble the document as document-kit's block model (no packing). */
export function buildDocxDocument(
  parsed: ParsedPdf,
  values: DocxOverlayValues,
  options: DocxOptions = {},
): Document {
  const { form, answers } = toForm(parsed, values);
  const { document } = pdfFormDocument(
    form,
    parsed.pages.map((page) => ({ bytes: dataUrlToUint8(page.pngDataUrl) })),
    answers,
    { font: options.fieldFont ?? FIELD_FONT, outline: options.outlineFields ?? false, tick: options.checkGlyph ?? "X" },
  );
  return {
    ...document,
    metadata: {
      title: parsed.fileName.replace(/\.pdf$/i, ""),
      description: "Fill-in-Word overlay generated from a PDF form.",
    },
  };
}

export async function buildDocx(
  parsed: ParsedPdf,
  values: DocxOverlayValues,
  options: DocxOptions = {},
): Promise<Blob> {
  const bytes = await writeDocx(buildDocxDocument(parsed, values, options), { creator: "WordPDFer" });
  return new Blob([bytes], { type: DOCX_TYPE });
}

/**
 * Find the answers that do not fit where they go, so that a person can be told before the file is used: a cut-off
 * answer looks like a complete one. Measured with standard font widths, so one that only just fits can be named too.
 * Rich content is not measured, since a template's tags are not the text that will stand there.
 */
export function checkAnswers(
  parsed: Pick<ParsedPdf, "pages" | "widgets">,
  values: DocxOverlayValues,
  options: Pick<DocxOptions, "fieldFont"> = {},
): AnswerIssue[] {
  const { form, answers } = toForm(parsed, values);
  return pdfFormIssues(form, answers, { font: options.fieldFont ?? FIELD_FONT });
}

function toForm(parsed: Pick<ParsedPdf, "pages" | "widgets">, values: DocxOverlayValues) {
  // Widgets name their page by its index, which need not be its place in the list.
  const place = new Map(parsed.pages.map((page, i) => [page.index, i]));
  const fields: PdfFormField[] = [];
  const answers: Record<string, PdfFormAnswer> = {};
  for (const widget of parsed.widgets) {
    const page = place.get(widget.page);
    if (page === undefined) continue;
    fields.push(toField(widget, page));
    const answer = toAnswer(widget, values[widget.id]);
    if (answer !== undefined) answers[widget.id] = answer;
  }
  const pages = parsed.pages.map((page) => ({ width: page.widthPt, height: page.heightPt }));
  return { form: { pages, fields }, answers };
}

function toField(widget: FieldWidget, page: number): PdfFormField {
  const { x, y, w, h } = widget.rect;
  return {
    id: widget.id,
    page,
    name: widget.name,
    kind: widget.kind,
    x,
    y,
    width: w,
    height: h,
    readOnly: widget.readOnly,
    required: false,
    hidden: false,
    multiline: widget.multiline ?? false,
    align: widget.align ?? "left",
    ...(widget.maxLen ? { maxLength: widget.maxLen } : {}),
  };
}

function toAnswer(widget: FieldWidget, value: DocxOverlayValue | undefined): PdfFormAnswer | undefined {
  if (value === undefined || typeof value === "string") return value;
  if (typeof value === "boolean") {
    // Only a box can be ticked; a text field given a boolean stays empty.
    return widget.kind === "checkbox" || widget.kind === "radio" ? value : undefined;
  }
  return value.runs
    .filter((run) => run.text.length > 0)
    .map((run) => ({
      type: "text" as const,
      text: run.text,
      ...(run.bold === undefined ? {} : { bold: run.bold }),
      ...(run.font === undefined ? {} : { font: run.font }),
      ...(run.size === undefined ? {} : { size: run.size / 2 }), // half-points to points
    }));
}

export function dataUrlToUint8(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  const b64 = dataUrl.slice(comma + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
