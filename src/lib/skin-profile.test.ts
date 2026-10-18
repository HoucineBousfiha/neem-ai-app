/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyProfileEdit, chipsProfile, parseProfileConcerns, parseProfileEdit, severityForScore } from "./skin-profile.ts";

describe("parseProfileConcerns", () => {
  it("keeps known concerns once each, drops unknown ones and unknown areas", () => {
    const parsed = parseProfileConcerns([
      { concern: "acne", severity: "moderate", score: 60, areas: ["cheeks", "elbows"], visual: "red bumps" },
      { concern: "acne", severity: "high", score: 90, areas: [], visual: null },
      { concern: "eczema", severity: "high", score: 90, areas: [], visual: null },
      { concern: "dullness", severity: "mild", score: 20, areas: [], visual: null },
    ]);
    assert.deepEqual(parsed?.map((c) => c.concern), ["acne", "dullness"]);
    assert.deepEqual(parsed?.[0].areas, ["cheeks"]);
    assert.equal(parsed?.[0].visual, "red bumps");
  });

  it("keeps the score inside its severity's band", () => {
    const [c] = parseProfileConcerns([{ concern: "redness", severity: "mild", score: 95, areas: [] }])!;
    assert.equal(c.severity, "mild");
    assert.equal(severityForScore(c.score), "mild");
  });

  it("fills in usual areas when none are named, and caps the list at six", () => {
    const many = ["acne", "blackheads", "excess_oil", "dark_spots", "uneven_tone", "redness", "dryness"].map((concern) => ({
      concern,
      severity: "moderate",
      score: 50,
      areas: [],
    }));
    const parsed = parseProfileConcerns(many)!;
    assert.equal(parsed.length, 6);
    assert.deepEqual(parsed[1].areas, ["nose", "chin"]);
  });

  it("returns null when nothing valid is left", () => {
    assert.equal(parseProfileConcerns([{ concern: "freckles", severity: "high" }]), null);
    assert.equal(parseProfileConcerns("acne"), null);
  });
});

describe("chips and edits", () => {
  it("builds a moderate profile from chips alone", () => {
    const profile = chipsProfile(["acne", "dryness", "acne"]);
    assert.deepEqual(profile.map((c) => [c.concern, c.severity]), [
      ["acne", "moderate"],
      ["dryness", "moderate"],
    ]);
  });

  it("changes a severity and its score together", () => {
    const edited = applyProfileEdit(chipsProfile(["acne", "redness"]), { concern: "acne", severity: "high" })!;
    assert.equal(edited[0].severity, "high");
    assert.equal(severityForScore(edited[0].score), "high");
  });

  it("removes a concern but never the last one", () => {
    const two = chipsProfile(["acne", "redness"]);
    assert.deepEqual(applyProfileEdit(two, { concern: "acne", remove: true })?.map((c) => c.concern), ["redness"]);
    assert.equal(applyProfileEdit(chipsProfile(["acne"]), { concern: "acne", remove: true }), null);
    assert.equal(applyProfileEdit(two, { concern: "dryness", severity: "mild" }), null);
  });

  it("validates edit requests", () => {
    assert.deepEqual(parseProfileEdit({ concern: "acne", severity: "mild" }), { concern: "acne", severity: "mild" });
    assert.equal(parseProfileEdit({ concern: "acne", severity: "extreme" }), null);
    assert.equal(parseProfileEdit({ concern: "warts", remove: true }), null);
  });
});
