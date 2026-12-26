/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_HISTORY, mergeAnswer, parseVisits, type Seen, unsent } from "./marketplace/visits.ts";

const NOW = 1_800_000_000_000;

test("visits come back newest first, one per page, never in the future", () => {
  assert.deepEqual(
    parseVisits(
      [
        { slug: "a", at: 5 },
        { slug: "b", at: NOW + 60_000 },
        { slug: "a", at: 9 },
      ],
      NOW,
    ),
    [
      { slug: "b", at: NOW },
      { slug: "a", at: 9 },
    ],
  );
  assert.deepEqual(parseVisits([], NOW), []);
});

test("anything else is refused", () => {
  assert.equal(parseVisits(undefined, NOW), null);
  assert.equal(parseVisits([{ slug: "Not A Slug", at: 1 }], NOW), null);
  assert.equal(parseVisits([{ slug: "a", at: "1" }], NOW), null);
  assert.equal(parseVisits([{ slug: "a", at: -1 }], NOW), null);
  assert.equal(parseVisits([null], NOW), null);
  assert.equal(parseVisits(Array.from({ length: MAX_HISTORY + 1 }, (_, i) => ({ slug: `p${i}`, at: i })), NOW), null);
});

test("a signed-in device sends only what the account doesn't know", () => {
  const seen = { products: [{ slug: "new", at: 9, unsent: true as const }, { slug: "old", at: 5 }], shops: [] };
  assert.deepEqual(unsent(seen), { products: [{ slug: "new", at: 9 }], shops: [] });
});

test("the account's list wins, and what was opened meanwhile stays", () => {
  const sent: Seen[] = [{ slug: "a", at: 5, unsent: true }, { slug: "cleared", at: 1 }];
  const now: Seen[] = [{ slug: "b", at: 9, unsent: true }, ...sent];
  assert.deepEqual(mergeAnswer([{ slug: "elsewhere", at: 7 }, { slug: "a", at: 5 }], now, sent), [
    { slug: "b", at: 9, unsent: true },
    { slug: "elsewhere", at: 7 },
    { slug: "a", at: 5 },
  ]);
  // The same product, opened again while it was being sent.
  assert.deepEqual(mergeAnswer([{ slug: "a", at: 5 }], [{ slug: "a", at: 8, unsent: true }], [{ slug: "a", at: 5, unsent: true }]), [{ slug: "a", at: 8, unsent: true }]);
});
