/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readTryCode, readTryLink, showTryCode } from "./try-code.ts";

describe("a product's code from the website", () => {
  it("reads what people type", () => {
    assert.equal(readTryCode("a1b 2c3"), "A1B2C3");
    assert.equal(readTryCode("A1B-2C3"), "A1B2C3");
    assert.equal(readTryCode("oilsz9"), "011529");
    assert.equal(readTryCode("A1B2C"), null);
    assert.equal(readTryCode("A1B2C3D"), null);
    assert.equal(readTryCode("A1BXC3"), null);
    assert.equal(showTryCode("A1B2C3"), "A1B 2C3");
  });

  it("reads the QR code's link, and nothing else", () => {
    for (const link of ["https://neemai.app/try/eye-cream-1a2b3c", "https://neemai.app/ar/try/eye-cream-1a2b3c?from=web", "http://localhost:3000/fr/try/eye-cream-1a2b3c/", "neemaiapp://try/eye-cream-1a2b3c"]) {
      assert.equal(readTryLink(link), "eye-cream-1a2b3c", link);
    }
    for (const link of ["https://neemai.app/product/eye-cream", "https://neemai.app/try/", "https://neemai.app/try/a/b", "javascript:alert(1)", "try/eye-cream", "WIFI:S:home;;"]) assert.equal(readTryLink(link), null, link);
  });
});
