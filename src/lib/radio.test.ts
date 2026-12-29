import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { fillPdf } from "./fillPdf";
import { readWidgets } from "./pdf";

describe("radio buttons", () => {
  it("reads each button's own value and selects it in the filled PDF", async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([200, 100]);
    const smoke = source.getForm().createRadioGroup("Smoke");
    ["Yes", "No", "N/A"].forEach((option, i) => smoke.addOptionToPage(option, page, { x: 10 + i * 30, y: 10, width: 12, height: 12 }));
    const bytes = await source.save();

    const widgets = readWidgets(bytes);
    expect(widgets.map((widget) => widget.exportValue)).toEqual(["Yes", "No", "N/A"]);

    const raw = bytes.slice().buffer as ArrayBuffer;
    const filled = await fillPdf({ fileName: "smoke.pdf", pages: [], widgets, raw }, { "0:1": true });
    expect((await PDFDocument.load(filled)).getForm().getRadioGroup("Smoke").getSelected()).toBe("No");
  });
});
