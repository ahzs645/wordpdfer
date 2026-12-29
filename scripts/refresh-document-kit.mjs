// Rebuild vendor/document-kit from a clean checkout of https://github.com/ahzs645/document-kit:
//   (cd ../document-kit && npm ci) && npm run refresh:document-kit -- ../document-kit
// The copy holds only what WordPDFer calls: the PDF form reader, the form's Word document, and the Word writer.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";

const [checkout] = process.argv.slice(2);
if (!checkout) throw new Error("Usage: node scripts/refresh-document-kit.mjs DOCUMENT_KIT_CHECKOUT");
const source = path.resolve(checkout);
const git = (...args) => execFileSync("git", ["-C", source, ...args], { encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("Use a clean Document Kit checkout before refreshing the copy.");
const revision = git("rev-parse", "HEAD");
execFileSync("npm", ["run", "build"], { cwd: source, stdio: "inherit" }); // for the type declarations

const target = path.resolve(import.meta.dirname, "../vendor/document-kit");
const ENTRY = path.join(source, "wordpdfer-entry.ts"); // made up by the plugin below, never written
const src = (file) => JSON.stringify(path.join(source, "src", file));
const result = await build({
  configFile: false,
  logLevel: "warn",
  root: source,
  plugins: [
    {
      name: "document-kit-copy",
      enforce: "pre",
      resolveId: (id) => (id === ENTRY ? id : null),
      load(id) {
        if (id === ENTRY) {
          return `export { pdfFormDocument, readPdfForm, WrongPasswordError } from ${src("pdf-form/index.ts")};
export { writeDocx } from ${src("docx/write.ts")};`;
        }
        // Excel ranges set as Word tables bring in the kit's workbook, chart and slide readers, half the size of the copy.
        if (id === path.join(source, "src/docx/spreadsheet.ts")) {
          return `export function spreadsheetTable() { throw new Error("WordPDFer's copy of document-kit leaves out Excel ranges."); }`;
        }
        return null;
      },
    },
  ],
  build: {
    write: false,
    target: "es2022",
    minify: false,
    lib: { entry: { index: ENTRY }, formats: ["es"] },
    rolldownOptions: { external: ["docx", "fflate", "fast-xml-parser"] },
  },
});
const chunks = (Array.isArray(result) ? result[0] : result).output;
if (chunks.length !== 1 || !chunks[0].code) throw new Error("Expected one file from the Document Kit build.");
const unknown = chunks[0].imports.filter((name) => !["docx", "fflate", "fast-xml-parser"].includes(name));
if (unknown.length) throw new Error(`Document Kit now needs ${unknown.join(", ")}: add it to WordPDFer's dependencies.`);

const files = {
  "index.mjs": `// Built from document-kit ${revision}. Do not edit: run scripts/refresh-document-kit.mjs.\n${chunks[0].code}`,
  "index.d.mts": `import type { Document } from "./types/model/types";
export { pdfFormDocument, readPdfForm } from "./types/pdf-form/index";
export type { PdfForm, PdfFormAnswer, PdfFormDocument, PdfFormDocumentOptions, PdfFormField, PdfFormIssue } from "./types/pdf-form/index";
export type { Document, RichText } from "./types/model/types";
export class WrongPasswordError extends Error {}
export function writeDocx(document: Document, options?: { creator?: string }): Promise<Uint8Array<ArrayBuffer>>;
`,
};
const copies = {
  LICENSE: "LICENSE",
  "NOTICE-REAMKIT.md": "NOTICE-REAMKIT.md",
  "types/model/types.d.ts": "dist/types/model/types.d.ts",
  "types/pdf-form/read.d.ts": "dist/types/pdf-form/read.d.ts",
  "types/pdf-form/document.d.ts": "dist/types/pdf-form/document.d.ts",
};
files["types/pdf-form/index.d.ts"] = `export { readPdfForm } from "./read";
export type { PdfForm, PdfFormField } from "./read";
export { pdfFormDocument } from "./document";
export type { PdfFormAnswer, PdfFormDocument, PdfFormDocumentOptions, PdfFormIssue } from "./document";
`;

for (const old of ["types", "index.mjs", "index.d.mts"]) await rm(path.join(target, old), { recursive: true, force: true });
for (const [name, original] of Object.entries(copies)) {
  await mkdir(path.dirname(path.join(target, name)), { recursive: true });
  await copyFile(path.join(source, original), path.join(target, name));
}
for (const [name, contents] of Object.entries(files)) await writeFile(path.join(target, name), contents);

const checksums = {};
for (const name of [...Object.keys(copies), ...Object.keys(files)].sort()) {
  checksums[name] = createHash("sha256").update(await readFile(path.join(target, name))).digest("hex");
}
await writeFile(
  path.join(target, "provenance.json"),
  `${JSON.stringify({ repository: "https://github.com/ahzs645/document-kit", revision, files: checksums }, null, 2)}\n`,
);
console.log(`Copied document-kit ${revision.slice(0, 7)} (${Math.round(files["index.mjs"].length / 1024)} kB).`);
