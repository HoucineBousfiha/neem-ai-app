/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BAD_RECORD_REASONS, needsCare, tooManyWaiting } from "./order-safety.ts";
import { checkDecline, SHOP_DECLINE_REASONS } from "./seller-orders.ts";

describe("order safety", () => {
  it("limits the orders waiting for a call, with more room for an account", () => {
    assert.equal(tooManyWaiting(2, false), false);
    assert.equal(tooManyWaiting(3, false), true);
    assert.equal(tooManyWaiting(3, true), false);
    assert.equal(tooManyWaiting(6, true), true);
  });

  it("asks for care after two bad ends, unless more were delivered", () => {
    assert.equal(needsCare({ bad: 0, delivered: 0 }), false);
    assert.equal(needsCare({ bad: 1, delivered: 0 }), false);
    assert.equal(needsCare({ bad: 2, delivered: 0 }), true);
    assert.equal(needsCare({ bad: 2, delivered: 2 }), false);
    assert.equal(needsCare({ bad: 3, delivered: 2 }), true);
  });

  it("only counts reasons a shop can give", () => {
    for (const reason of BAD_RECORD_REASONS) assert.ok(SHOP_DECLINE_REASONS.includes(reason));
    assert.deepEqual(checkDecline("rejected", "fake_order", ""), { ok: true, reason: "fake_order", note: null });
  });
});
