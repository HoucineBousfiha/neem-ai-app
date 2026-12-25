import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readBrand, readOfferLines, readOrderContact, readShopDetails, readTerm } from "./marketplace/admin-forms.ts";

const id = "11111111-1111-4111-8111-111111111111";

describe("admin forms", () => {
  it("reads an offer's prices and stock, and names the field at fault", () => {
    assert.deepEqual(readOfferLines({ variants: [{ id, price: 14900, stock: 3 }] }), { ok: true, value: [{ id, price: 14900, stock: 3 }] });
    assert.deepEqual(readOfferLines({ variants: [{ id, price: 0, stock: 3 }] }), { ok: false, field: "price" });
    assert.deepEqual(readOfferLines({ variants: [{ id, price: 149.5, stock: 3 }] }), { ok: false, field: "price" });
    assert.deepEqual(readOfferLines({ variants: [{ id, price: 100, stock: -1 }] }), { ok: false, field: "stock" });
    assert.deepEqual(readOfferLines({ variants: [{ id, price: 100, stock: 1 }, { id, price: 200, stock: 1 }] }), { ok: false, field: "variants" });
    assert.deepEqual(readOfferLines(null), { ok: false, field: "variants" });
  });
  it("tidies names and needs all three languages", () => {
    assert.deepEqual(readBrand({ name: "  La   Roche ", active: true }), { ok: true, value: { name: "La Roche", active: true } });
    assert.deepEqual(readBrand({ name: "X", active: true }), { ok: false, field: "name" });
    assert.deepEqual(readTerm({ names: { en: "Serums", fr: "Sérums", ar: "" }, sortOrder: 1, active: true }), { ok: false, field: "names" });
    assert.equal(readTerm({ names: { en: "Serums", fr: "Sérums", ar: "سيروم" }, sortOrder: 1, active: false }).ok, true);
  });
  it("stores phones in one format", () => {
    assert.deepEqual(readOrderContact({ name: "Test Buyer", phone: "06 12 34 56 78", address: "1 rue du Test" }), { ok: true, value: { name: "Test Buyer", phone: "+212612345678", address: "1 rue du Test" } });
    assert.deepEqual(readOrderContact({ name: "Test Buyer", phone: "123", address: "1 rue du Test" }), { ok: false, field: "phone" });
    const shop = readShopDetails({ name: "Test shop", phone: "0612345678", whatsapp: "", instagram: "@neem.skin" });
    assert.deepEqual(shop, { ok: true, value: { name: "Test shop", phone: "+212612345678", whatsapp: "+212612345678", instagram: "neem.skin" } });
  });
});
