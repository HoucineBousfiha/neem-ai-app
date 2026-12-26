/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { canPromote, isDay, MAX_SHOP_DEALS, promoPrice, promotionLength, promotionProblem, promotionState, splitDeals } from "./promotions.ts";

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

describe("a shop's deals", () => {
  const item = (id: number, price: number, compareAtPrice: number | null) => ({ id, price, compareAtPrice });

  it("puts the biggest discounts first and shows no product twice", () => {
    const { deals, others } = splitDeals([item(1, 100, null), item(2, 90, 100), item(3, 50, 100), item(4, 100, 100)]);
    assert.deepEqual(deals.map(({ id }) => id), [3, 2]);
    assert.deepEqual(others.map(({ id }) => id), [1, 4]);
  });

  it("leaves what the row can't hold among the others", () => {
    const { deals, others } = splitDeals(Array.from({ length: MAX_SHOP_DEALS + 3 }, (_, id) => item(id, 50, 100)));
    assert.equal(deals.length, MAX_SHOP_DEALS);
    assert.equal(others.length, 3);
  });
});
