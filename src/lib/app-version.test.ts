/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isOlderThan } from "./app-version.ts";

describe("isOlderThan", () => {
  it("compares each part as a number", () => {
    assert.equal(isOlderThan("1.2.9", "1.2.10"), true);
    assert.equal(isOlderThan("1.10.0", "1.9.0"), false);
    assert.equal(isOlderThan("0.9", "1.0.0"), true);
  });

  it("treats missing parts as 0 and equal versions as up to date", () => {
    assert.equal(isOlderThan("1.2", "1.2.0"), false);
    assert.equal(isOlderThan("1.2.0", "1.2.0"), false);
    assert.equal(isOlderThan("1.2", "1.2.1"), true);
  });

  it("never blocks on a missing or unreadable version", () => {
    assert.equal(isOlderThan(null, "2.0.0"), false);
    assert.equal(isOlderThan("1.0.0", null), false);
    assert.equal(isOlderThan("1.0.0", "2.0"), true);
    assert.equal(isOlderThan("1.0.0", "v2"), false);
    assert.equal(isOlderThan("1.0.0-beta", "2.0.0"), false);
  });
});
