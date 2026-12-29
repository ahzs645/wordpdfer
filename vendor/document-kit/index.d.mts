import type { Document } from "./types/model/types";
export { pdfFormDocument, readPdfForm } from "./types/pdf-form/index";
export type { PdfForm, PdfFormAnswer, PdfFormDocument, PdfFormDocumentOptions, PdfFormField, PdfFormIssue } from "./types/pdf-form/index";
export type { Document, RichText } from "./types/model/types";
export class WrongPasswordError extends Error {}
export function writeDocx(document: Document, options?: { creator?: string }): Promise<Uint8Array<ArrayBuffer>>;
