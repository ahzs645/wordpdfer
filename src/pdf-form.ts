// Read a PDF's form fields without drawing its pages: no pdf.js, no worker, no Word code.
export { readPdfForm, WrongPasswordError } from "../vendor/document-kit/form.mjs";
export type { PdfForm, PdfFormField, PdfFormListing } from "../vendor/document-kit/form.mjs";
