import assert from "node:assert/strict";
import { test } from "node:test";

import { alertTime, timeWhenQueued } from "./alert-time.ts";

test("a longer text stays longer, never past the limit", () => {
  const time = (length: number) => alertTime({ kind: "success", text: "x".repeat(length), action: false });
  assert.equal(time(10), 3200);
  assert.equal(time(100), 7500);
  assert.equal(time(1000), 12_000);
});

test("a button adds time, and Try again stays longest", () => {
  assert.equal(alertTime({ kind: "info", text: "Removed", action: true }), 7200);
  assert.equal(alertTime({ kind: "error", text: "Not saved", action: true }), 12_000);
  assert.ok(alertTime({ kind: "error", text: "Not saved", action: false }) < 12_000);
});

test("with another waiting, a button is still there long enough to press", () => {
  assert.equal(timeWhenQueued(12_000, true), 5000);
  assert.equal(timeWhenQueued(6500, false), 1800);
  assert.equal(timeWhenQueued(1000, true), 1000);
});
