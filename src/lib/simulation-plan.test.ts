/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Relevance } from "./product-analysis.ts";
import { buildSimulationPlan, GENERATED_DAYS, MAX_REDUCTION, scoresOn } from "./simulation-plan.ts";
import { chipsProfile, parseProfileConcerns } from "./skin-profile.ts";

const relevance = (concerns: Relevance["concerns"]): Relevance => ({ score: 0, targeted: 0, summary: "", concerns });

describe("buildSimulationPlan", () => {
  const profile = parseProfileConcerns([
    { concern: "acne", severity: "high", score: 80, areas: ["cheeks"] },
    { concern: "dark_spots", severity: "moderate", score: 55, areas: ["cheeks"] },
    { concern: "redness", severity: "mild", score: 30, areas: ["nose"] },
  ])!;
  const plan = buildSimulationPlan(
    profile,
    relevance([
      { concern: "acne", match: 85, evidence: "ingredient", basis: ["Salicylic Acid"], note: "" },
      { concern: "dark_spots", match: 50, evidence: "claim", basis: ["Evens tone"], note: "" },
      { concern: "redness", match: 0, evidence: "none", basis: [], note: "" },
    ]),
  );

  it("plans Day 30, 60 and 90 separately, growing gently and never past the cap", () => {
    const acne = GENERATED_DAYS.map((day) => plan.days[day].changes.find((c) => c.concern === "acne")!.reduction);
    assert.ok(acne[0] < acne[1] && acne[1] < acne[2], `${acne}`);
    assert.ok(acne[2] <= MAX_REDUCTION);
  });

  it("ends a well-supported concern almost cleared by Day 90", () => {
    const strong = buildSimulationPlan(
      [{ concern: "acne", severity: "high", score: 80, areas: ["forehead"] }] as never,
      { score: 9, targeted: 1, summary: "", concerns: [{ concern: "acne", match: 95, evidence: "ingredient", basis: [], note: "" }] },
    );
    const acne = strong.days[90].changes[0];
    assert.ok(acne.reduction >= 0.9 && acne.reduction <= MAX_REDUCTION);
    assert.match(acne.instruction, /almost entirely cleared/);
  });

  it("keeps unsupported concerns exactly as they are", () => {
    for (const day of GENERATED_DAYS) {
      assert.ok(plan.days[day].unchanged.includes("redness"));
      assert.equal(plan.days[day].changes.some((c) => c.concern === "redness"), false);
    }
  });

  it("lets slow concerns lag fast ones", () => {
    const at30 = (concern: string) => plan.days[30].changes.find((c) => c.concern === concern)?.reduction ?? 0;
    // Dark spots fade slowly, and their claim-only support is weaker: barely any change by Day 30.
    assert.ok(at30("dark_spots") < at30("acne"));
  });

  it("names the areas and the amount in each instruction", () => {
    const change = plan.days[90].changes.find((c) => c.concern === "acne")!;
    assert.match(change.instruction, /cheeks/);
    assert.match(change.instruction, /less visible/);
  });

  it("reports the remaining score per day, Day 0 being the profile", () => {
    assert.deepEqual(scoresOn(plan, profile, 0).map((s) => s.score), [80, 55, 30]);
    const day90 = scoresOn(plan, profile, 90);
    assert.ok(day90[0].score < 80 && day90[0].score > 80 * (1 - MAX_REDUCTION) - 1);
    assert.equal(day90[2].score, 30);
  });

  it("falls back to a conservative scenario when nothing is supported", () => {
    const conservative = buildSimulationPlan(
      chipsProfile(["acne", "dullness"]),
      relevance([
        { concern: "acne", match: 0, evidence: "none", basis: [], note: "" },
        { concern: "dullness", match: 0, evidence: "none", basis: [], note: "" },
      ]),
    );
    assert.equal(conservative.conservative, true);
    for (const day of GENERATED_DAYS) {
      assert.deepEqual(conservative.days[day].changes.map((c) => c.concern), day === 30 ? [] : ["dullness"]);
      assert.ok(conservative.days[day].unchanged.includes("acne"));
    }
  });
});
