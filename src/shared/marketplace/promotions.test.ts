/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { canPromote, isDay, promoPrice, promotionLength, promotionProblem, promotionState } from "./promotions.ts";

const today = "2026-12-26";
const form = { products: ["a"], percent: 20, from: today, to: "2027-01-01" };

describe("promotions", () => {
  it("takes the percentage off, to what cash can pay", () => {
    assert.equal(promoPrice(11_900, 20), 9_520);
    assert.equal(promoPrice(9_999, 15), 8_500);
    assert.equal(promoPrice(14_950, 33), 10_020);
    assert.equal(promoPrice(3, 70), 1);
  });

  it("accepts a promotion of up to 30 days, from today to 60 days ahead", () => {
    assert.equal(promotionProblem(form, today), null);
    assert.equal(promotionProblem({ ...form, to: "2027-01-24" }, today), null);
    assert.equal(promotionProblem({ ...form, to: "2027-01-25" }, today), "too_long");
    assert.equal(promotionProblem({ ...form, from: "2026-12-25" }, today), "past");
    assert.equal(promotionProblem({ ...form, from: "2027-02-25", to: "2027-02-26" }, today), "too_far");
    assert.equal(promotionProblem({ ...form, to: "2026-12-25" }, today), "days");
    assert.equal(promotionProblem({ ...form, to: "2027-02-30" }, today), "days");
  });

  it("refuses no products and a percentage out of range", () => {
    assert.equal(promotionProblem({ ...form, products: [] }, today), "products");
    for (const percent of [4, 71, 12.5, Number.NaN]) assert.equal(promotionProblem({ ...form, percent }, today), "percent");
  });

  it("runs through its last day, unless stopped", () => {
    const days = { from: "2026-12-26", to: "2026-12-28", stopped: false };
    assert.equal(promotionLength(days), 3);
    assert.equal(promotionState(days, "2026-12-25"), "coming");
    assert.equal(promotionState(days, "2026-12-28"), "running");
    assert.equal(promotionState(days, "2026-12-29"), "ended");
    assert.equal(promotionState({ ...days, stopped: true }, "2026-12-27"), "ended");
    assert.equal(isDay("2026-12-26T00:00"), false);
  });

  it("keeps a product to one promotion at a time", () => {
    assert.equal(canPromote({ state: "live", promotion: null }), true);
    assert.equal(canPromote({ state: "in_review", promotion: null }), false);
    assert.equal(canPromote({ state: "live", promotion: { percent: 10, from: today, to: today, running: true } }), false);
  });
});
