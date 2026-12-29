/**
 * A Word document that looks like the PDF form: each page is a picture of the PDF's page, with a text frame over every
 * field. It is an ordinary kit document, so `document-kit/docx` writes it and `document-kit/layout` prints it.
 */
import type { Document, ImageData, RichText } from '../model/types';
import type { PdfForm } from './read';
/**
 * What goes in a field: `true` ticks a check box or radio button; text goes in any field; rich text goes in run by run,
 * so a template engine's tags stay whole in runs of their own.
 */
export type PdfFormAnswer = string | boolean | RichText;
export interface PdfFormDocumentOptions {
    /** The document's title in its properties. */
    title?: string;
    /** The font of the answers; Arial by default. */
    font?: string;
    /** What a ticked box holds; `X` by default. */
    tick?: string;
    /** Draw a light outline round every field, so that blanks are easy to find in Word. Off by default. */
    outline?: boolean;
}
/** An answer that is not in the document as given, or that may not be readable there. Show these to the person. */
export interface PdfFormIssue {
    /**
     * - `overflow`: longer than its box. A one-line box cuts it off; a box of several lines grows over what is below it.
     *   Measured with the font's standard widths, so an answer that only just fits can be named too.
     * - `tooLong`: more characters than the field takes (`maxLength`).
     * - `hidden`: the PDF does not show the field, so the answer is left out.
     * - `unknownField`: no field has this id, so the answer is left out.
     */
    kind: 'overflow' | 'tooLong' | 'hidden' | 'unknownField';
    /** The key the answer was given under. */
    id: string;
    /** The field's name; absent for `unknownField`. */
    name?: string;
    message: string;
}
export interface PdfFormDocument {
    document: Document;
    /** Empty when every answer is in the document and fits. */
    issues: PdfFormIssue[];
}
/** What the Word document needs of a form: its pages and its fields. */
export type PdfFormLayout = Pick<PdfForm, 'pages' | 'fields'>;
/**
 * Find the answers that would not be in the Word document as given, or not be readable there, without making it: to warn
 * while a form is being filled in. {@link pdfFormDocument} finds the same ones.
 */
export declare function pdfFormIssues(form: PdfFormLayout, answers: Readonly<Record<string, PdfFormAnswer | null | undefined>>, options?: Pick<PdfFormDocumentOptions, 'font'>): PdfFormIssue[];
/**
 * Build the Word overlay of a PDF form.
 *
 * @param form     The form, as `readPdfForm` reads it.
 * @param pictures A picture of each page, in order, drawn by the caller (the kit draws no PDF pages); null leaves that
 *                 page white. Draw them without the form's own answers, or those print under the ones given here.
 * @param answers  By field id. A field without one gets an empty frame to type in; an unticked box gets none.
 */
export declare function pdfFormDocument(form: PdfFormLayout, pictures: readonly (ImageData | null)[], answers?: Readonly<Record<string, PdfFormAnswer | null | undefined>>, options?: PdfFormDocumentOptions): PdfFormDocument;
