/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Relevance } from "./product-analysis.ts";
import { buildSimulationPlan } from "./simulation-plan.ts";
import { parseProfileConcerns } from "./skin-profile.ts";
import { buildTimelineInsights, reductionPercent } from "./timeline-insights.ts";

describe("buildTimelineInsights", () => {
  const profile = parseProfileConcerns([
    { concern: "redness", severity: "mild", score: 30, areas: ["nose"] },
    { concern: "acne", severity: "high", score: 80, areas: ["cheeks"] },
    { concern: "dark_spots", severity: "moderate", score: 55, areas: ["cheeks"] },
  ])!;
  const relevance: Relevance = {
    score: 6.4,
    targeted: 2,
    summary: "Salicylic acid targets breakouts.",
    concerns: [
      { concern: "acne", match: 85, evidence: "ingredient", basis: ["Salicylic Acid"], note: "Clears pores." },
      { concern: "dark_spots", match: 50, evidence: "claim", basis: ["Evens tone"], note: "" },
    ],
  };
  const plan = buildSimulationPlan(profile, relevance);
  const insights = buildTimelineInsights(profile, relevance, plan);

  it("keeps every concern of the profile, the best-supported change first", () => {
    assert.deepEqual(insights.concerns.map((c) => c.concern), ["acne", "dark_spots", "redness"]);
  });

  it("reads each day's change from the plan, growing day by day", () => {
    const acne = insights.concerns[0];
    assert.ok(acne.reduction[30] > 0 && acne.reduction[30] < acne.reduction[60] && acne.reduction[60] < acne.reduction[90]);
    assert.equal(acne.reduction[90], plan.days[90].changes.find((c) => c.concern === "acne")!.reduction);
  });

  it("carries the label evidence, and treats a concern missing from relevance as unsupported", () => {
    assert.deepEqual(insights.concerns[0].basis, ["Salicylic Acid"]);
    const redness = insights.concerns.find((c) => c.concern === "redness")!;
    assert.equal(redness.evidence, "none");
    assert.deepEqual(redness.reduction, { 30: 0, 60: 0, 90: 0 });
  });

  it("gives the pace and the overall match", () => {
    assert.equal(insights.concerns.find((c) => c.concern === "dark_spots")!.pace, "slow");
    assert.equal(insights.score, 6.4);
    assert.equal(insights.summary, "Salicylic acid targets breakouts.");
  });
});

describe("reductionPercent", () => {
  it("rounds, and never shows a planned change as 0%", () => {
    assert.equal(reductionPercent(0), 0);
    assert.equal(reductionPercent(0.003), 1);
    assert.equal(reductionPercent(0.456), 46);
  });
});
