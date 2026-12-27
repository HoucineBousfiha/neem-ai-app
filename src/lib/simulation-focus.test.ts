import assert from "node:assert/strict";
import { test } from "node:test";

import { focusOf, focusProfile, focusRelevance, type FocusWords, parseFocusAnswers, suggestedAnswers } from "./simulation-focus.ts";
import { PROFILE_CONCERNS, type SkinConcern } from "./skin-concerns.ts";

const WORDS: FocusWords = { noteIngredient: "{{ingredient}}", noteStated: "stated", noteCategory: "kind", summary: "{{concerns}}", today: "{{concerns}}", unchanged: "-", little: "l", clear: "c", strong: "s" };
const NAMES = Object.fromEntries(PROFILE_CONCERNS.map((concern) => [concern, concern])) as Record<SkinConcern, string>;
const facts = (over: object) => ({ category: null, ingredients: [], name: null, claims: [], ...over }) as Parameters<typeof focusRelevance>[0];

test("an eye cream is about the eyes, whatever else its label says", () => {
  const focus = focusOf(facts({ category: "eye_cream", concerns: ["acne", "dark_circles"] }));
  assert.equal(focus?.zone, "eyes");
  assert.deepEqual(focus?.concerns.map((entry) => [entry.concern, entry.areas]), [["dark_circles", ["under_eyes"]]]);
});

test("what is stated wins over ingredients, and the kind of product comes last", () => {
  assert.equal(focusOf(facts({ category: "serum", concerns: ["dark_spots"], ingredients: ["Niacinamide"] }))?.concerns[0].basis, "stated");
  const byIngredient = focusOf(facts({ category: "serum", ingredients: ["Aqua", "Salicylic Acid"] }));
  assert.deepEqual(byIngredient?.concerns.map((entry) => entry.concern).sort(), ["acne", "blackheads"]);
  assert.equal(focusOf(facts({ category: "eye_cream" }))?.concerns[0].basis, "category");
});

test("nothing says what it is for: no focus is made up", () => {
  assert.equal(focusOf(facts({ category: "serum", name: "Daily Serum", ingredients: ["Aqua", "Glycerin"] })), null);
});

test("every question needs its answer, and 'none' leaves the concern out", () => {
  const focus = focusOf(facts({ category: "eye_cream", concerns: ["dark_circles", "puffiness"] }))!;
  assert.equal(parseFocusAnswers({ dark_circles: "high" }, focus), null);
  assert.equal(parseFocusAnswers({ dark_circles: "very", puffiness: "none" }, focus), null);
  const answers = parseFocusAnswers({ dark_circles: "high", puffiness: "none", acne: "high" }, focus)!;
  assert.deepEqual(answers, { dark_circles: "high", puffiness: "none" });
  assert.deepEqual(focusProfile(focus, answers).map((entry) => [entry.concern, entry.severity]), [["dark_circles", "high"]]);
  assert.deepEqual(focusProfile(focus, { dark_circles: "none", puffiness: "none" }), []);
});

test("only what the person said of their skin is suggested", () => {
  const focus = focusOf(facts({ category: "eye_cream", concerns: ["dark_circles", "puffiness"] }))!;
  assert.deepEqual(suggestedAnswers(focus, [{ concern: "dark_circles", severity: "mild" }]), { dark_circles: "mild" });
});

test("the match is stronger with a known ingredient, and lower for what is rinsed off", () => {
  const match = (over: object) => {
    const product = facts(over);
    const focus = focusOf(product)!;
    const profile = focusProfile(focus, Object.fromEntries(focus.concerns.map(({ concern }) => [concern, "moderate"])));
    return focusRelevance(product, profile, WORDS, NAMES, () => 5).concerns[0].match;
  };
  const serum = match({ category: "serum", ingredients: ["Salicylic Acid"] });
  assert.ok(serum > match({ category: "serum", concerns: ["blackheads"] }));
  assert.ok(serum > match({ category: "cleanser", ingredients: ["Salicylic Acid"] }));
});
