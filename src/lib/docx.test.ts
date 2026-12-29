import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildDocx, checkAnswers } from "./docx";
import type { ParsedPdf } from "./types";

const ONE_PIXEL_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function fixture(): ParsedPdf {
  return {
    fileName: "source.pdf",
    raw: new ArrayBuffer(0),
    pages: [
      {
        index: 0,
        widthPt: 612,
        heightPt: 792,
        rotation: 0,
        pngDataUrl: ONE_PIXEL_PNG,
        pngWidthPx: 1,
        pngHeightPx: 1,
      },
    ],
    widgets: [
      {
        id: "0:0",
        page: 0,
        name: "notes",
        kind: "text",
        rect: { x: 72, y: 72, w: 240, h: 20 },
        readOnly: false,
      },
      {
        id: "0:1",
        page: 0,
        name: "approved",
        kind: "checkbox",
        rect: { x: 72, y: 110, w: 12, h: 12 },
        readOnly: false,
        exportValue: "Yes",
      },
    ],
  };
}

describe("buildDocx", () => {
  it("keeps rich overlay tags in independent Word runs", async () => {
    const blob = await buildDocx(fixture(), {
      "0:0": { runs: [{ text: "<<fields.notes>>" }] },
      "0:1": {
        runs: [
          { text: "<<cs_{fields.approved==true}>>" },
          { text: "X", bold: true },
          { text: "<<es_>>" },
        ],
      },
    });

    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");

    expect(xml).toContain("&lt;&lt;fields.notes&gt;&gt;");
    expect(xml).toContain("&lt;&lt;cs_{fields.approved==true}&gt;&gt;");
    expect(xml).toContain("&lt;&lt;es_&gt;&gt;");
    expect(xml).toMatch(/cs_\{fields\.approved==true\}[^<]*<\/w:t><\/w:r><w:r[^>]*>.*?<w:t[^>]*>X<\/w:t>/s);
  });

  it("sets each answer in a frame at its field, ticks boxes, and names the file", async () => {
    const parsed = fixture();
    const blob = await buildDocx(parsed, { "0:0": "Made up", "0:1": true });
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    // 72 pt from the left and top, and 1.1 pt in from the field's sides.
    expect(xml).toMatch(/<w:framePr [^>]*w:x="1462"/);
    expect(xml).toMatch(/<w:framePr [^>]*w:y="1440"/);
    expect(xml).toMatch(/>Made up<.*>X</s);
    const core = await zip.file("docProps/core.xml")!.async("string");
    expect(core).toContain("<dc:creator>WordPDFer</dc:creator>");
    expect(core).toContain("<dc:title>source</dc:title>");
  });

  it("takes run sizes in half-points, and leaves a text field given a boolean empty", async () => {
    const big = await buildDocx(fixture(), { "0:0": { runs: [{ text: "Tag", size: 30 }] }, "0:1": false });
    const xml = async (blob: Blob) =>
      (await JSZip.loadAsync(await blob.arrayBuffer())).file("word/document.xml")!.async("string");
    expect(await xml(big)).toContain('<w:sz w:val="30"/>');
    const empty = await xml(await buildDocx(fixture(), { "0:0": true }));
    expect(empty).toContain("<w:framePr");
    expect(empty).not.toContain("<w:t");
  });

  it("places widgets by their page's index when only some pages are given", async () => {
    const parsed = fixture();
    parsed.pages[0].index = 3;
    for (const widget of parsed.widgets) widget.page = 3;
    parsed.widgets.push({ ...parsed.widgets[0], id: "0:9", page: 0 });
    const zip = await JSZip.loadAsync(await (await buildDocx(parsed, { "0:0": "Here", "0:9": "Elsewhere" })).arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Here");
    expect(xml).not.toContain("Elsewhere");
  });
});

describe("checkAnswers", () => {
  const long = "A made-up answer that goes on. ".repeat(4);

  it("names a one-line answer that would be cut off, and one with too many characters", () => {
    const form = fixture();
    form.widgets.push({ id: "0:2", page: 0, name: "code", kind: "text", rect: { x: 72, y: 140, w: 200, h: 20 }, readOnly: false, maxLen: 4 });
    expect(checkAnswers(form, { "0:0": "Short", "0:1": true, "0:2": "1234" })).toEqual([]);
    expect(checkAnswers(form, { "0:0": long, "0:2": "12345" }).map((issue) => [issue.kind, issue.name])).toEqual([
      ["overflow", "notes"],
      ["tooLong", "code"],
    ]);
  });

  it("lets a box of several lines hold what fits on them, and leaves template tags alone", () => {
    const form = fixture();
    form.widgets[0] = { ...form.widgets[0], multiline: true, rect: { x: 72, y: 72, w: 240, h: 80 } };
    expect(checkAnswers(form, { "0:0": long })).toEqual([]);
    expect(checkAnswers(form, { "0:0": long.repeat(8) })).toHaveLength(1);
    expect(checkAnswers(fixture(), { "0:0": { runs: [{ text: `<<${long}>>` }] } })).toEqual([]);
  });
});
