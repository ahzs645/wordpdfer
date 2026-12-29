import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import provenance from "../../vendor/document-kit/provenance.json";

it("keeps the copy of document-kit as it was built", () => {
  const vendor = new URL("../../vendor/document-kit/", import.meta.url);
  const now = Object.fromEntries(
    Object.keys(provenance.files).map((name) => [
      name,
      createHash("sha256").update(readFileSync(new URL(name, vendor))).digest("hex"),
    ]),
  );
  expect(now).toEqual(provenance.files);
});
