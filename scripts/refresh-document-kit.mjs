// Rebuild vendor/document-kit from a clean checkout of https://github.com/ahzs645/document-kit:
//   (cd ../document-kit && npm ci) && npm run refresh:document-kit -- ../document-kit
// The copy holds only what WordPDFer calls: the PDF form reader and the form's Word document (form.mjs), and the Word
// writer (index.mjs, which has the rest too). Reading a form alone then loads no Word code.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { build } from "vite";

const [checkout] = process.argv.slice(2);
if (!checkout) throw new Error("Usage: node scripts/refresh-document-kit.mjs DOCUMENT_KIT_CHECKOUT");
const source = path.resolve(checkout);
const git = (...args) => execFileSync("git", ["-C", source, ...args], { encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("Use a clean Document Kit checkout before refreshing the copy.");
const revision = git("rev-parse", "HEAD");
execFileSync("npm", ["run", "build"], { cwd: source, stdio: "inherit" }); // for the type declarations

const EXTERNAL = ["docx", "fflate", "fast-xml-parser"];
const target = path.resolve(import.meta.dirname, "../vendor/document-kit");
const src = (file) => JSON.stringify(path.join(source, "src", file));
const FORM = `export { pdfFormDocument, pdfFormIssues, readPdfForm, WrongPasswordError } from ${src("pdf-form/index.ts")};`;
// Made up by the plugin below, never written.
const ENTRIES = {
  form: { id: path.join(source, "wordpdfer-form.ts"), code: FORM },
  index: { id: path.join(source, "wordpdfer-index.ts"), code: `${FORM}\nexport { writeDocx } from ${src("docx/write.ts")};` },
};
const entryCode = new Map(Object.values(ENTRIES).map(({ id, code }) => [id, code]));
const result = await build({
  configFile: false,
  logLevel: "warn",
  root: source,
  plugins: [
    {
      name: "document-kit-copy",
      enforce: "pre",
      resolveId: (id) => (entryCode.has(id) ? id : null),
      load(id) {
        if (entryCode.has(id)) return entryCode.get(id);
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
    lib: { entry: Object.fromEntries(Object.entries(ENTRIES).map(([name, { id }]) => [name, id])), formats: ["es"] },
    rolldownOptions: {
      external: EXTERNAL,
      // Names without a hash, so that a refresh changes files rather than replacing them.
      output: { entryFileNames: "[name].mjs", codeSplitting: { groups: [{ name: "shared", minShareCount: 2 }] }, chunkFileNames: "[name].mjs" },
    },
  },
});
const chunks = (Array.isArray(result) ? result[0] : result).output;
const own = chunks.map((chunk) => chunk.fileName);
if (chunks.some((chunk) => !chunk.code)) throw new Error("Expected only code from the Document Kit build.");
const unknown = chunks.flatMap((chunk) => chunk.imports).filter((name) => ![...own, ...EXTERNAL].includes(name));
if (unknown.length) throw new Error(`Document Kit now needs ${unknown.join(", ")}: add it to WordPDFer's dependencies.`);

const files = {
  ...Object.fromEntries(
    chunks.map(({ fileName, code }) => [fileName, `// Built from document-kit ${revision}. Do not edit: run scripts/refresh-document-kit.mjs.\n${code}`]),
  ),
  "form.d.mts": `export * from "./types/pdf-form/index";
export class WrongPasswordError extends Error {}
`,
  "index.d.mts": `import type { Document } from "./types/model/types";
export * from "./form.mjs";
export type { Document, RichText } from "./types/model/types";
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
export type { PdfForm, PdfFormField, PdfFormListing } from "./read";
export { pdfFormDocument, pdfFormIssues } from "./document";
export type { PdfFormAnswer, PdfFormDocument, PdfFormDocumentOptions, PdfFormIssue } from "./document";
`;

for (const old of ["types", ...(await readdir(target)).filter((name) => /\.(mjs|mts)$/.test(name))]) await rm(path.join(target, old), { recursive: true, force: true });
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
console.log(`Copied document-kit ${revision.slice(0, 7)} (${own.map((name) => `${name} ${Math.round(files[name].length / 1024)} kB`).join(", ")}).`);
