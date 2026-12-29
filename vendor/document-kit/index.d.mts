import type { Document } from "./types/model/types";
export * from "./form.mjs";
export type { Document, RichText } from "./types/model/types";
export function writeDocx(document: Document, options?: { creator?: string }): Promise<Uint8Array<ArrayBuffer>>;
