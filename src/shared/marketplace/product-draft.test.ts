import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyDraft, confirmDraft, editDraft, inventsStrength, isPrinted, newDraftForm, parseProductDraft } from "./product-draft.ts";

const options = { categories: new Set(["serums", "moisturisers"]), photoCount: 2 };
const answer = {
  status: "read",
  label_text: "ATLAS SKIN\nSérum Éclat 10% Niacinamide\nRéduit l'apparence\ndes taches. Appliquer matin et soir. 30 ml e",
  brand: "Atlas Skin",
  brand_sure: true,
  name: "Sérum Éclat",
  name_sure: true,
  category: "serums",
  category_sure: true,
  ingredients_photo: 2,
  ingredients: ["Aqua", "Niacinamide", "Glycerin"],
  ingredients_complete: true,
  description: "A serum with 10% niacinamide.",
  benefits: [{ text: "Reduces the look of dark spots", quote: "Réduit l’apparence des taches" }],
  concerns: [{ id: "dark_spots", quote: "des taches" }],
  usage: { text: "Apply morning and evening.", quote: "Appliquer matin et soir" },
  sizes: [{ label: "30ML", quote: "30 ml" }],
  photo_order: [2, 1],
  simulatable: true,
};
const parse = (change: object) => parseProductDraft({ ...answer, ...change }, options)!;

describe("product draft from photos", () => {
  it("keeps what the pack says and asks to confirm the AI's own words", () => {
    const draft = parse({});
    assert.equal(draft.values.ingredients, "Aqua, Niacinamide, Glycerin");
    assert.equal(draft.values.benefits, "Reduces the look of dark spots");
    assert.deepEqual(draft.values.concerns, ["dark_spots"]);
    assert.deepEqual(draft.sizes, ["30 ml"]);
    assert.deepEqual(draft.photoOrder, [1, 0]);
    assert.deepEqual(draft.check, ["description", "concerns"]);
  });

  it("drops what the pack doesn't say", () => {
    const draft = parse({
      benefits: [{ text: "Erases wrinkles", quote: "anti-rides" }, { text: "20% stronger", quote: "Niacinamide" }],
      concerns: [{ id: "acne", quote: "acne" }, { id: "made_up", quote: "des taches" }],
      usage: { text: "Use weekly", quote: "" },
      sizes: [{ label: "50 ml", quote: "50 ml" }],
      description: "A serum with 15 % niacinamide.",
    });
    assert.deepEqual([draft.values.benefits, draft.values.concerns, draft.values.usage, draft.sizes, draft.values.description], ["", [], "", [], ""]);
  });

  it("takes ingredients only from a photo of the list", () => {
    assert.equal(parse({ ingredients_photo: null }).values.ingredients, "");
    assert.equal(parse({ ingredients_photo: 3 }).values.ingredients, "");
    assert.ok(parse({ ingredients_complete: false }).check.includes("ingredients"));
  });

  it("flags a brand, name or category it isn't sure of", () => {
    assert.deepEqual(parse({ brand: "Atlas Skincare", name_sure: false, category_sure: false }).check, ["brand", "name", "category", "description", "concerns"]);
    assert.equal(parse({ category: "perfume" }).values.categoryId, "");
  });

  it("refuses answers that aren't a draft, and a photo order that isn't whole", () => {
    assert.equal(parseProductDraft(null, options), null);
    assert.equal(parseProductDraft({ status: "ok" }, options), null);
    assert.deepEqual(parse({ photo_order: [1, 1] }).photoOrder, [0, 1]);
    assert.equal(parse({ brand: "", name: "" }).status, "unreadable");
    assert.equal(parse({ status: "not_skincare" }).values.name, "");
    // Missing parts leave gaps, never an error.
    assert.equal(parseProductDraft({ status: "read", name: "X1" }, options)?.values.benefits, "");
  });

  it("matches printed words whole, whatever the accents and breaks", () => {
    assert.equal(isPrinted("Reduit l apparence des taches", answer.label_text), true);
    assert.equal(isPrinted("clat", answer.label_text), false);
    assert.equal(isPrinted("واقي", "كريم واقي من الشمس"), true);
    assert.equal(inventsStrength("1,5 %", "1.5% BHA"), false);
    assert.equal(inventsStrength("5%", "1.5% BHA"), true);
  });

  it("never changes what the seller typed or confirmed", () => {
    const typed = editDraft(newDraftForm("from search"), "brand", { brandName: "Mine", brandId: null });
    const filled = applyDraft(typed, parse({}));
    assert.equal(filled.values.brandName, "Mine");
    assert.equal(filled.values.name, "Sérum Éclat");
    assert.deepEqual(filled.check, ["description", "concerns"]);
    const confirmed = confirmDraft(filled, "description");
    assert.deepEqual(confirmed.check, ["concerns"]);
    const again = applyDraft(confirmed, parse({ description: "Something else.", name: "" }));
    assert.equal(again.values.description, "A serum with 10% niacinamide.");
    assert.equal(again.values.name, "Sérum Éclat");
    assert.deepEqual(editDraft(again, "concerns", { concerns: [] }).check, []);
  });
});
