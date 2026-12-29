import { PDFArray, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { readWidgets } from "./pdf";

describe("readWidgets", () => {
  it("gives each field its place from the page's top left, its settings and its value", async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([200, 100]);
    const form = source.getForm();
    const notes = form.createTextField("notes");
    notes.enableMultiline();
    notes.setText("Made up");
    notes.addToPage(page, { x: 10, y: 60, width: 80, height: 30, borderWidth: 0 });
    const code = form.createTextField("code");
    code.setMaxLength(4);
    code.enableReadOnly();
    code.addToPage(page, { x: 10, y: 30, width: 40, height: 12, borderWidth: 0 });
    const agreed = form.createCheckBox("agreed");
    agreed.addToPage(page, { x: 100, y: 60, width: 12, height: 12, borderWidth: 0 });
    agreed.check();
    const side = form.createDropdown("side");
    side.addOptions(["Left", "Right"]);
    side.select("Right");
    side.addToPage(page, { x: 100, y: 30, width: 60, height: 14, borderWidth: 0 });

    const widgets = readWidgets(await source.save());
    expect(widgets).toMatchObject([
      { id: "0:0", page: 0, name: "notes", kind: "text", rect: { x: 10, y: 10, w: 80, h: 30 }, multiline: true, defaultText: "Made up", readOnly: false },
      { id: "0:1", name: "code", kind: "text", rect: { x: 10, y: 58, w: 40, h: 12 }, multiline: false, maxLen: 4, readOnly: true, align: "left" },
      { id: "0:2", name: "agreed", kind: "checkbox", exportValue: "Yes", defaultChecked: true },
      { id: "0:3", name: "side", kind: "dropdown", options: ["Left", "Right"], defaultText: "Right" },
    ]);
  });

  it("counts a field's widgets as the field does when the page lists them the other way round", async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([200, 100]);
    const size = source.getForm().createRadioGroup("size");
    ["Small", "Large"].forEach((option, i) => size.addOptionToPage(option, page, { x: 10 + i * 30, y: 10, width: 12, height: 12 }));
    const annotations = page.node.lookup(PDFName.of("Annots"), PDFArray);
    page.node.set(PDFName.of("Annots"), source.context.obj(annotations.asArray().reverse()));

    const widgets = readWidgets(await source.save());
    expect(widgets.map((widget) => [widget.id, widget.exportValue, widget.fieldIndex])).toEqual([
      ["0:0", "Large", 1],
      ["0:1", "Small", 0],
    ]);
  });
});
