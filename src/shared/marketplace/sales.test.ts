/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bestBar, changePercent, chartTop, lostReason, periodRange, salesBars } from "./sales.ts";

describe("shop sales", () => {
  it("compares a period with the one just before, as long", () => {
    assert.deepEqual(periodRange("week", "2026-12-26"), { from: "2026-12-20", to: "2026-12-26", beforeFrom: "2026-12-13", beforeTo: "2026-12-19" });
    assert.equal(periodRange("month", "2026-03-01").from, "2026-01-31");
    assert.equal(periodRange("quarter", "2026-12-26").from, "2026-09-27");
  });

  it("puts each day in its bar and keeps the empty ones", () => {
    const week = salesBars("week", "2026-12-26", [
      { day: "2026-12-20", amount: 100, orders: 1 },
      { day: "2026-12-26", amount: 300, orders: 2 },
      { day: "2026-12-19", amount: 999, orders: 9 },
    ]);
    assert.deepEqual(week.map((bar) => bar.amount), [100, 0, 0, 0, 0, 0, 300]);
    const quarter = salesBars("quarter", "2026-12-26", [
      { day: "2026-09-27", amount: 100, orders: 1 },
      { day: "2026-10-03", amount: 50, orders: 1 },
      { day: "2026-12-26", amount: 300, orders: 2 },
    ]);
    assert.equal(quarter.length, 13);
    assert.deepEqual([quarter[0], quarter[12]], [{ day: "2026-09-27", amount: 150, orders: 2 }, { day: "2026-12-20", amount: 300, orders: 2 }]);
  });

  it("finds the best bar, the latest on a tie, none without a sale", () => {
    const bar = (amount: number) => ({ day: "2026-12-26", amount, orders: 1 });
    assert.equal(bestBar([bar(5), bar(9), bar(9), bar(0)]), 2);
    assert.equal(bestBar([bar(0), bar(0)]), null);
  });

  it("says how much more or less, only when there is something to compare with", () => {
    assert.equal(changePercent(150, 100), 50);
    assert.equal(changePercent(0, 100), -100);
    assert.equal(changePercent(100, 0), null);
  });

  it("tops the chart with a round amount", () => {
    assert.equal(chartTop(0), 1000);
    assert.equal(chartTop(12_900), 20_000);
    assert.equal(chartTop(100_000), 100_000);
    assert.equal(chartTop(810_000), 1_000_000);
  });

  it("names why an order was lost", () => {
    assert.equal(lostReason({ status: "rejected", reason: "out_of_stock", delivered: false }), "out_of_stock");
    assert.equal(lostReason({ status: "cancelled", reason: "timeout", delivered: false }), "timeout");
    assert.equal(lostReason({ status: "cancelled", reason: null, delivered: false }), "neem");
    assert.equal(lostReason({ status: "returned", reason: null, delivered: false }), "refused");
    assert.equal(lostReason({ status: "returned", reason: null, delivered: true }), "returned");
  });
});
