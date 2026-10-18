/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { brandLogo } from "./brand-logos.ts";

describe("brandLogo", () => {
  it("matches brands however the label spells them", () => {
    assert.equal(brandLogo("L'Oréal Paris").slug, "loreal-paris");
    assert.equal(brandLogo("L'OREAL").slug, "loreal-paris");
    assert.equal(brandLogo("La Roche-Posay").slug, "la-roche-posay");
    assert.equal(brandLogo("Avène").slug, "avene");
    assert.equal(brandLogo("KIEHL'S SINCE 1851").slug, "kiehls");
    assert.equal(brandLogo("Garnier SkinActive").slug, "garnier");
    assert.equal(brandLogo("A-DERMA").slug, "a-derma");
    assert.equal(brandLogo("svr").slug, "svr");
  });

  it("falls back to the unknown-brand bottle", () => {
    assert.equal(brandLogo(null).slug, "unknown-brand");
    assert.equal(brandLogo("  ").slug, "unknown-brand");
    assert.equal(brandLogo("Maison Inconnue").slug, "unknown-brand");
    assert.equal(brandLogo("SVR Lab Copy").slug, "unknown-brand");
  });
});
