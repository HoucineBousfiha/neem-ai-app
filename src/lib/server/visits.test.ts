/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_HISTORY, parseVisits } from "./marketplace/visits.ts";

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
