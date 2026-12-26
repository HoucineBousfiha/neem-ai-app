import assert from "node:assert/strict";
import { test } from "node:test";

import { readSearchWords, type WordReading } from "./search-words.ts";

const BRANDS = ["CeraVe", "La Roche-Posay", "Laroche", "The Ordinary", "Avène", "Vichy", "Paula's Choice", "SVR", "Garnier"];
const reads = (search: string, expected: Partial<WordReading> | null) =>
  assert.deepEqual(
    readSearchWords(search, BRANDS),
    expected && { category: null, concerns: [], ingredients: [], brand: null, minPrice: null, maxPrice: null, keywords: "", ...expected },
    search,
  );

test("reads the kind of product, in three languages", () => {
  reads("سيروم", { category: "serums" });
  reads("crème hydratante", { category: "moisturisers" });
  reads("creme hydratante", { category: "moisturisers" });
  reads("hydrating cream", { category: "moisturisers" });
  reads("eye cream", { category: "eye-care" });
  reads("crème solaire", { category: "sunscreen" });
  reads("واقي الشمس", { category: "sunscreen" });
  reads("غسول للوجه", { category: "cleansers" });
});

test("reads prices", () => {
  reads("serum under 200", { category: "serums", maxPrice: 200 });
  reads("sérum à moins de 200 dh", { category: "serums", maxPrice: 200 });
  reads("serum 150dh", { category: "serums", maxPrice: 150 });
  reads("سيروم اقل من ٢٠٠ درهم", { category: "serums", maxPrice: 200 });
  reads("crème entre 100 et 250 dirhams", { category: "moisturisers", minPrice: 100, maxPrice: 250 });
  reads("cream 100-250 mad", { category: "moisturisers", minPrice: 100, maxPrice: 250 });
  reads("serum over 300", { category: "serums", minPrice: 300 });
});

test("a number that isn't a price stays a word", () => {
  reads("sunscreen spf 50", { category: "sunscreen", keywords: "spf 50" });
  reads("niacinamide 10% + zinc 1%", { ingredients: ["niacinamide"], keywords: "10% + zinc 1%" });
});

test("reads concerns and ingredients", () => {
  reads("cream for dry skin", { category: "moisturisers", concerns: ["dryness"] });
  reads("crème pour peau sèche", { category: "moisturisers", concerns: ["dryness"] });
  reads("كريم للبشرة الجافة", { category: "moisturisers", concerns: ["dryness"] });
  reads("sérum contre les taches", { category: "serums", concerns: ["dark_spots"] });
  reads("vitamin c serum", { category: "serums", ingredients: ["vitamin c"] });
  reads("sérum à l'acide hyaluronique", { category: "serums", ingredients: ["hyaluronic acid"] });
});

test("reads brands, written apart, together or with a letter off", () => {
  reads("la roche posay", { brand: "La Roche-Posay" });
  reads("laroche posay serum", { brand: "La Roche-Posay", category: "serums" });
  reads("avene", { brand: "Avène" });
  reads("the ordinary", { brand: "The Ordinary" });
  reads("cerve", { brand: "CeraVe" });
  reads("garnie cream", { brand: "Garnier", category: "moisturisers" });
});

test("never guesses: unknown words stay, and what is ruled out is left to a real reading", () => {
  reads("brosse à dents", null);
  reads("shoes", null);
  reads("", null);
  reads("cream without retinol", null);
  reads("crème sans parfum", null);
  reads("snail serum", { category: "serums", keywords: "snail" });
  reads("serum mask", { category: "serums", keywords: "mask" });
});
