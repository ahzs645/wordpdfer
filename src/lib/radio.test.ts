import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { fillPdf } from "./fillPdf";
import { buttonOnValue } from "./pdf";
import type { FieldWidget } from "./types";

describe("radio buttons", () => {
  it("reads each button's own value and selects it in the filled PDF", async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([200, 100]);
    const smoke = source.getForm().createRadioGroup("Smoke");
    ["Yes", "No", "N/A"].forEach((option, i) => smoke.addOptionToPage(option, page, { x: 10 + i * 30, y: 10, width: 12, height: 12 }));
    const bytes = await source.save();

    const loading = getDocument({ data: bytes.slice() });
    const annotations = await (await (await loading.promise).getPage(1)).getAnnotations();
    await loading.destroy();
    const widgets = annotations.map((annotation, i): FieldWidget => ({
      id: `0:${i}`, page: 0, name: "Smoke", kind: "radio", rect: { x: 0, y: 0, w: 12, h: 12 }, readOnly: false,
      exportValue: buttonOnValue(annotation),
    }));
    expect(widgets.map((widget) => widget.exportValue)).toEqual(["Yes", "No", "N/A"]);

    const raw = bytes.slice().buffer as ArrayBuffer;
    const filled = await fillPdf({ fileName: "smoke.pdf", pages: [], widgets, raw }, { "0:1": true });
    expect((await PDFDocument.load(filled)).getForm().getRadioGroup("Smoke").getSelected()).toBe("No");
  });

  it("keeps a checkbox's export value, and falls back to On", () => {
    expect(buttonOnValue({ exportValue: "Yes" })).toBe("Yes");
    expect(buttonOnValue({ radioButton: true, buttonValue: null })).toBe("On");
  });
});
