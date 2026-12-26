import assert from "node:assert/strict";
import { test } from "node:test";

import { AWAY_MS, canRestart, CHECK_EVERY_MS, shouldCheck } from "./app-update-rules.ts";

const calm = { pending: true, awayMs: AWAY_MS, pathname: "/home", busy: false };

test("restarts for a waiting update after a long time away, on a tab with nothing to lose", () => {
  for (const pathname of ["/home", "/basket", "/account"]) assert.equal(canRestart({ ...calm, pathname }), true);
});

test("never restarts without an update, after a short time away, or while something is open", () => {
  assert.equal(canRestart({ ...calm, pending: false }), false);
  assert.equal(canRestart({ ...calm, awayMs: AWAY_MS - 1 }), false);
  assert.equal(canRestart({ ...calm, busy: true }), false);
});

test("never restarts over a page that holds something", () => {
  for (const pathname of ["/", "/explore", "/simulate", "/simulate/simulation", "/checkout", "/my-shop/products/new", "/free-simulation", "/assistant", "/quick-add", "/sign-in"]) {
    assert.equal(canRestart({ ...calm, pathname }), false, pathname);
  }
});

test("asks for an update at most once per interval", () => {
  assert.equal(shouldCheck(1000, null), true);
  assert.equal(shouldCheck(CHECK_EVERY_MS, 1), false);
  assert.equal(shouldCheck(CHECK_EVERY_MS + 1, 1), true);
});
