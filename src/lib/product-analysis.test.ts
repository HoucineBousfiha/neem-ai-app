/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EVIDENCE_CAP,
  isVerified,
  normalizedProductKey,
  parseProductExtraction,
  parseProductReport,
  parseRelevance,
  type ProductExtraction,
  unverifiedFields,
} from "./product-analysis.ts";
import { chipsProfile } from "./skin-profile.ts";

const reading = (change: Record<string, unknown> = {}) => ({
  status: "identified",
  brand: "CeraVe",
  name: "Foaming Facial Cleanser",
  category: "cleanser",
  size: "236 ml",
  ingredients: ["Aqua", "Niacinamide", "Ceramide NP", "Hyaluronic Acid"],
  actives: [{ name: "Niacinamide", strength: null }],
  claims: ["Cleanses without drying"],
  confidence: "high",
  ...change,
});

describe("parseProductExtraction", () => {
  it("accepts a clear reading and marks it verified", () => {
    const p = parseProductExtraction(reading(), "photo")!;
    assert.equal(p.status, "identified");
    assert.equal(isVerified(p), true);
    assert.deepEqual(unverifiedFields(p), []);
  });

  it("drops actives that the label doesn't back up (no invented ingredients)", () => {
    const p = parseProductExtraction(reading({ actives: [{ name: "Retinol", strength: "1%" }, { name: "Niacinamide", strength: null }] }), "photo")!;
    assert.deepEqual(p.actives.map((a) => a.name), ["Niacinamide"]);
  });

  it("downgrades 'identified' without a name, and never keeps 'high' confidence then", () => {
    const p = parseProductExtraction(reading({ name: null }), "photo")!;
    assert.equal(p.status, "partial");
    assert.equal(p.confidence, "medium");
    assert.equal(isVerified(p), false);
    assert.ok(unverifiedFields(p).includes("name"));
  });

  it("treats an empty reading as unreadable", () => {
    const p = parseProductExtraction(reading({ status: "partial", brand: null, name: null, ingredients: [], actives: [], claims: [] }), "photo")!;
    assert.equal(p.status, "unreadable");
  });

  it("strips product details from non-skincare photos", () => {
    const p = parseProductExtraction(reading({ status: "not_skincare" }), "photo")!;
    assert.deepEqual([p.ingredients, p.actives, p.claims], [[], [], []]);
  });

  it("rejects malformed answers and unknown categories", () => {
    assert.equal(parseProductExtraction({ status: "great" }, "photo"), null);
    assert.equal(parseProductExtraction(reading({ category: "toothpaste" }), "photo")?.category, null);
  });

  it("never verifies a typed product", () => {
    assert.equal(isVerified(parseProductExtraction(reading(), "manual")!), false);
  });

  it("normalizes catalog keys", () => {
    assert.equal(normalizedProductKey("La Roche-Posay", "Effaclar  Duo(+)"), normalizedProductKey("la roche posay", "effaclar duo +"));
  });
});

describe("parseRelevance", () => {
  const product = parseProductExtraction(reading(), "photo") as ProductExtraction;
  const profile = chipsProfile(["acne", "excess_oil", "dark_spots"]);

  it("caps each match by its evidence and only keeps basis items from the label", () => {
    const r = parseRelevance(
      {
        concerns: [
          { concern: "excess_oil", match: 99, evidence: "ingredient", basis: ["Niacinamide"], note: "…" },
          { concern: "acne", match: 90, evidence: "ingredient", basis: ["Salicylic Acid"], note: "…" },
        ],
        summary: "May help with shine.",
      },
      product,
      profile,
    )!;
    const oil = r.concerns.find((c) => c.concern === "excess_oil")!;
    const acne = r.concerns.find((c) => c.concern === "acne")!;
    const spots = r.concerns.find((c) => c.concern === "dark_spots")!;
    assert.equal(oil.match, EVIDENCE_CAP.ingredient);
    // Salicylic acid isn't on this label: the claimed ingredient evidence falls back to the category.
    assert.equal(acne.evidence, "category");
    assert.deepEqual(acne.basis, []);
    assert.ok(acne.match <= EVIDENCE_CAP.category);
    // A concern the model skipped counts as unsupported.
    assert.deepEqual([spots.evidence, spots.match], ["none", 0]);
  });

  it("computes the overall score itself (0–9) and counts targeted concerns", () => {
    const r = parseRelevance(
      {
        concerns: profile.map((p) => ({ concern: p.concern, match: 85, evidence: "ingredient", basis: ["Niacinamide"], note: "" })),
        summary: "",
      },
      product,
      profile,
    )!;
    assert.equal(r.targeted, 3);
    assert.ok(r.score >= 8 && r.score <= 9);
  });
});

describe("parseProductReport", () => {
  it("keeps a known issue and a trimmed note", () => {
    assert.deepEqual(parseProductReport({ issue: "product", note: "  not this one " }), { issue: "product", note: "not this one" });
    assert.deepEqual(parseProductReport({ issue: "other", note: " " }), { issue: "other", note: null });
    assert.equal(parseProductReport({ issue: "inaccurate", note: "x".repeat(5000) })?.note?.length, 2000);
  });

  it("refuses anything else", () => {
    assert.equal(parseProductReport({ issue: "nope" }), null);
    assert.equal(parseProductReport(null), null);
  });
});
