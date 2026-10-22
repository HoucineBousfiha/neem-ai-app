/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ALLOWANCE_WINDOW_MS, allowanceFrom, PLUS_DAILY_SIMULATIONS } from "./simulation-allowance.ts";

const now = new Date("2026-10-22T15:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe("simulation allowance", () => {
  it("gives Neem Plus 5 simulations a day", () => {
    assert.equal(PLUS_DAILY_SIMULATIONS, 5);
    assert.deepEqual(allowanceFrom([], now), { limit: 5, used: 0, remaining: 5, nextAt: null });
  });

  it("counts only the last 24 hours, and frees the oldest slot first", () => {
    const a = allowanceFrom([hoursAgo(2), hoursAgo(20), hoursAgo(30)], now);
    assert.equal(a.used, 2);
    assert.equal(a.remaining, 3);
    // The one from 20 h ago is back in 4 h.
    assert.equal(a.nextAt, new Date(hoursAgo(20).getTime() + ALLOWANCE_WINDOW_MS).toISOString());
  });

  it("has nothing left at the limit, and never goes below zero", () => {
    const five = [1, 2, 3, 4, 5].map(hoursAgo);
    assert.equal(allowanceFrom(five, now).remaining, 0);
    assert.equal(allowanceFrom([...five, hoursAgo(6)], now).remaining, 0);
    // Exactly 24 h ago no longer counts.
    assert.equal(allowanceFrom([hoursAgo(24)], now).used, 0);
  });
});
