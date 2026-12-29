import assert from "node:assert/strict";
import { test } from "node:test";

import { type Copies, copyOf, FRESH_MS, keepCopy, OLD_MS } from "./kept-copies.ts";

const kept = (at: number): Copies => new Map([["home", { at, value: "copy" }]]);
const NOW = 10_000_000;

test("a young copy is given to anyone", () => {
  assert.deepEqual(copyOf(kept(NOW - FRESH_MS), "home", { now: NOW }), { value: "copy", old: false });
  assert.equal(copyOf(kept(NOW), "shop", { now: NOW }), null);
});

test("an old copy goes only to a reader who reads again behind it, and says it is old", () => {
  const copies = kept(NOW - FRESH_MS - 1);
  assert.equal(copyOf(copies, "home", { now: NOW }), null);
  assert.deepEqual(copyOf(copies, "home", { now: NOW, showsOld: true }), { value: "copy", old: true });
  assert.equal(copyOf(kept(NOW - OLD_MS - 1), "home", { now: NOW, showsOld: true }), null);
});

test("a reader told of a change never gets a copy from before it", () => {
  assert.equal(copyOf(kept(NOW - 2000), "home", { now: NOW, since: NOW - 1000, showsOld: true }), null);
  assert.ok(copyOf(kept(NOW - 500), "home", { now: NOW, since: NOW - 1000 }));
});

test("a slow reading that began earlier doesn't replace a newer one", () => {
  const copies: Copies = new Map();
  keepCopy(copies, "home", "new", NOW, 10);
  keepCopy(copies, "home", "late", NOW - 1, 10);
  assert.equal(copyOf(copies, "home", { now: NOW })?.value, "new");
});

test("full, it lets go of the copy nobody asked for the longest", () => {
  const copies: Copies = new Map();
  keepCopy(copies, "a", 1, NOW, 2);
  keepCopy(copies, "b", 2, NOW, 2);
  copyOf(copies, "a", { now: NOW });
  keepCopy(copies, "c", 3, NOW, 2);
  assert.deepEqual([...copies.keys()], ["a", "c"]);
});
