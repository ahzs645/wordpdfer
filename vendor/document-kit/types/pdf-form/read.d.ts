/** What a field is. A list box is a `dropdown` too: both choose from {@link PdfFormField.options}. */
export type PdfFormFieldKind = 'text' | 'checkbox' | 'radio' | 'dropdown';
/** One choice of a dropdown or list box. */
export interface PdfFormOption {
    /** What the form stores. */
    value: string;
    /** What the person sees; the same as `value` when the form gives one text. */
    label: string;
}
/**
 * One control on a page. A field shown in several places (a name repeated on every page, the buttons of one radio
 * group) is several of these with one `name`.
 */
export interface PdfFormField {
    /** Unique in the form: `page:index`, both from 0. */
    id: string;
    /** The page it is on, from 0. */
    page: number;
    /** The field's full name, its parents' names first (`person.address.city`). */
    name: string;
    kind: PdfFormFieldKind;
    /** Its box in points from the top-left corner of the page as shown, the page's turn and crop applied. */
    x: number;
    y: number;
    width: number;
    height: number;
    readOnly: boolean;
    required: boolean;
    /** The PDF does not show it: marked hidden or not for viewing, or its box has no size. */
    hidden: boolean;
    /** The field's description, which a viewer shows as its tooltip (`/TU`). */
    label?: string;
    /** Text: takes several lines. */
    multiline?: boolean;
    /** Text: its characters stand in `maxLength` equal boxes. */
    comb?: boolean;
    /** Text: the most characters it takes. */
    maxLength?: number;
    /** Text and dropdown: how its content is aligned. */
    align?: 'left' | 'center' | 'right';
    /** Text: what the PDF already holds. */
    value?: string;
    /** Check box and radio button: what this button stands for when it is on. Absent when the PDF does not say. */
    onValue?: string;
    /** Check box and radio button: it is on in the PDF. */
    checked?: boolean;
    /** Dropdown: its choices. */
    options?: PdfFormOption[];
    /** Dropdown: the `value` of each choice made in the PDF. */
    selected?: string[];
}
/** A page's size in points as it is shown, its turn applied. */
export interface PdfFormPage {
    width: number;
    height: number;
}
export interface PdfForm {
    pages: PdfFormPage[];
    /** Page by page, in the order each page lists them. Push buttons and signature fields are left out. */
    fields: PdfFormField[];
}
export interface ReadPdfFormOptions {
    /** The password of an encrypted PDF (its user password); empty by default. */
    password?: string;
}
/**
 * Read the fields of a fillable PDF.
 *
 * @param pdf The PDF's bytes.
 * @throws When the bytes are not a PDF; `WrongPasswordError` when the password does not open it.
 */
export declare function readPdfForm(pdf: Uint8Array, options?: ReadPdfFormOptions): PdfForm;
