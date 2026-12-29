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
    /** Dropdown: a list box that takes several choices. */
    multiple?: boolean;
}
/** One name in the form's own list of fields, whatever its kind and wherever it is shown. */
export interface PdfFormListing {
    /** The field's full name. Each name is listed once. */
    name: string;
    /** `button` is one to press (print, clear); `signature` a digital signature's place. Neither is in {@link PdfForm.fields}. */
    kind: PdfFormFieldKind | 'button' | 'signature';
    readOnly: boolean;
    required: boolean;
    /**
     * Where it is shown; empty for a field that is on no page. In the order the field lists its controls, which other
     * tools count them by and which need not be the order on the page.
     */
    places: PdfFormPlace[];
}
/** One control of a listed field, as the PDF itself places it. */
export interface PdfFormPlace {
    /** The page it is on, from 0. */
    page: number;
    /**
     * Its box as left, bottom, right, top in the page's own coordinates: from the bottom left, before the page's turn and
     * crop. Use it with other tools that read the PDF; a {@link PdfFormField} has the box as the page is shown.
     */
    rect: [number, number, number, number];
    /** The {@link PdfFormField.id} of this control; absent for a button to press and a signature. */
    id?: string;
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
    /** Every field the form names, in the form's own order; then any a page shows that the form does not list. */
    listed: PdfFormListing[];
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
