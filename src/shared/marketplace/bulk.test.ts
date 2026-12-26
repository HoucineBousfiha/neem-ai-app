/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type BulkCandidate, EXAMPLE_COLUMNS, findColumns, isSameProduct, itemLine, itemStates, mappingReady, matchSize, parseTable, readAmounts, readRows, startItem, sureMatch, tidyAmount } from "./bulk.ts";

describe("bulk upload", () => {
  it("reads a pasted sheet and both kinds of CSV", () => {
    assert.deepEqual(parseTable("Produit\tPrix\nCrème, jour\t149\n\n"), [["Produit", "Prix"], ["Crème, jour", "149"]]);
    assert.deepEqual(parseTable('\uFEFFnom;prix\r\n"Gel ""doux""; 200";12,5'), [["nom", "prix"], ['Gel "doux"; 200', "12,5"]]);
    assert.deepEqual(parseTable('name,price\n"Two\nlines",5'), [["name", "price"], ["Two\nlines", "5"]]);
  });

  it("knows the columns by name, in three languages, under a title row", () => {
    const fr = findColumns([["Mon stock 2026"], ["Marque", "Désignation", "Contenance", "Prix (MAD)", "Prix barré", "Qté"]]);
    assert.deepEqual(fr, { header: 1, mapping: { brand: 0, name: 1, size: 2, price: 3, compareAtPrice: 4, stock: 5 } });
    assert.ok(mappingReady(findColumns([["المنتج", "السعر", "الكمية"]]).mapping));
    assert.equal(findColumns([["Cream", "149", "3"]]).header, null);
  });

  it("reads amounts the way people write them, and refuses what could be two things", () => {
    assert.equal(tidyAmount("1.250,50 DH"), "1250,50");
    assert.equal(tidyAmount("1,250.50"), "1250,50");
    assert.equal(tidyAmount("MAD 149.00"), "149");
    assert.equal(tidyAmount("١٤٩٫٥"), "149,5");
    const amounts = (price: string, stock: string) => readAmounts({ price: tidyAmount(price), compareAtPrice: "", stock });
    assert.deepEqual(amounts("129,9", "4"), { price: 12990, compareAtPrice: null, stock: 4 });
    assert.ok(Number.isNaN(amounts("1,250", "4").price));
    assert.ok(Number.isNaN(amounts("1.000", "4").price));
    assert.ok(Number.isNaN(amounts("149", "").stock));
  });

  it("keeps the seller's own line numbers", () => {
    const table = parseTable("name;price;stock\nCream;10;2\n;5;1\nSerum;20;3,0");
    assert.deepEqual(readRows(table, 0, { name: 0, price: 1, stock: 2 }).map((row) => [row.row, row.name, row.stock]), [[2, "Cream", "2"], [4, "Serum", "3"]]);
  });

  it("matches by itself only what can't be another product", () => {
    const product = { brand: "La Roche-Posay", name: "Effaclar Purifying Foaming Gel" };
    assert.ok(isSameProduct({ brand: "LA ROCHE POSAY", name: "effaclar purifying foaming gel 200ml" }, product));
    assert.ok(isSameProduct({ brand: "", name: "La Roche-Posay Effaclar Purifying Foaming Gel" }, product));
    assert.ok(!isSameProduct({ brand: "", name: "Effaclar Purifying Foaming Gel" }, product));
    assert.ok(!isSameProduct({ brand: "La Roche-Posay", name: "Effaclar Gel" }, product));
    const spf = (name: string) => ({ brand: "Avène", name });
    assert.equal(sureMatch({ brand: "Avene", name: "Fluid SPF 50+" }, [spf("Fluid SPF 30"), spf("Fluid SPF 50+")])?.name, "Fluid SPF 50+");
    assert.equal(sureMatch({ brand: "Avene", name: "Serum 0,5%" }, [spf("Serum 5%")]), null);
    assert.equal(sureMatch({ brand: "Avene", name: "Fluid" }, [spf("Fluid"), spf("fluid")]), null);
  });

  it("finds the size named, or the only one when none is", () => {
    const sizes = [{ label: "30 ml" }, { label: "50 ml" }];
    assert.equal(matchSize({ name: "Cream", size: "50ML" }, sizes)?.label, "50 ml");
    assert.equal(matchSize({ name: "Cream 30ml", size: "" }, sizes)?.label, "30 ml");
    assert.equal(matchSize({ name: "Cream", size: "" }, sizes), null);
    assert.equal(matchSize({ name: "Cream", size: "" }, [sizes[0]!])?.label, "30 ml");
    assert.equal(matchSize({ name: "Cream", size: "40 ml" }, [sizes[0]!]), null);
  });

  it("skips a header it doesn't know", () => {
    assert.deepEqual(readRows([["Ref", "PVP", "Dispo"], ["Cream", "10", "1"]], null, { name: 0, price: 1, stock: 2 }).map((row) => row.name), ["Cream"]);
  });

  it("knows what each row waits for and what it changes", () => {
    const candidate = (offer: BulkCandidate["offer"]): BulkCandidate => ({ slug: "a", name: "Cream", brand: "Avène", imagePath: null, icon: null, variants: [{ id: "v1", label: "30 ml" }, { id: "v2", label: "50 ml" }], offer });
    const live = candidate({ status: "live", lines: [{ variantId: "v1", price: 10000, compareAtPrice: 12000, stock: 3, reserved: 2, active: true }, { variantId: "v2", price: 1, compareAtPrice: null, stock: 0, reserved: 0, active: false }] });
    const row = (size: string, price: string, stock: string, name = "Avene cream") => ({ row: 2, brand: "", name, size, price, compareAtPrice: "", stock });
    const state = (options: BulkCandidate[], ...rows: ReturnType<typeof row>[]) => itemStates(rows.map((one) => startItem(one, options, false)));
    assert.deepEqual(state([live], row("30 ml", "100", "3"), row("30 ml", "90", "3"), row("50 ml", "90", "3")), ["same", "twice", "new"]);
    assert.deepEqual(state([live], row("30 ml", "90", "3")), ["change"]);
    assert.deepEqual(state([live], row("30 ml", "100", "1")), ["change"]);
    assert.deepEqual(state([live], row("", "100", "1"), row("30 ml", "", "1"), row("30 ml", "9", "x"), row("30 ml", "9", "1", "Cream")), ["size", "price", "stock", "choose"]);
    assert.deepEqual([...state([], row("", "1", "1")), ...state([candidate({ status: "hidden", lines: [] })], row("", "1", "1"))], ["missing", "hidden"]);
    // A list without former prices leaves the one there, unless it no longer makes sense.
    assert.equal(itemLine(startItem(row("30 ml", "110", "3"), [live], false)).compareAtPrice, 12000);
    assert.equal(itemLine(startItem(row("30 ml", "130", "3"), [live], false)).compareAtPrice, null);
    assert.equal(itemLine(startItem(row("30 ml", "110", "3"), [live], true)).compareAtPrice, null);
  });

  it("reads back its own example's columns in each language", () => {
    for (const columns of Object.values(EXAMPLE_COLUMNS)) assert.deepEqual(findColumns([columns]).mapping, { brand: 0, name: 1, size: 2, price: 3, compareAtPrice: 4, stock: 5 });
  });
});
