/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";

import { aiCost } from "./sentry.ts";

const close = (actual: number | undefined, expected: number) => assert.ok(Math.abs((actual ?? NaN) - expected) < 1e-9, `${actual} ≠ ${expected}`);

test("prices a text call, with cached input at its own rate", () => {
  // gpt-6.1-sol: $2 / 1M input, $0.10 / 1M cached input, $10 / 1M output.
  const cost = aiCost("gpt-6.1-sol", { input_tokens: 10_000, output_tokens: 2_000, input_tokens_details: { cached_tokens: 4_000 } });
  close(cost?.input, (6_000 * 2 + 4_000 * 0.1) / 1e6);
  close(cost?.output, (2_000 * 10) / 1e6);
  close(cost?.total, 0.0124 + 0.02);
});

test("prices an image edit: text and image input apart, plus the generated image", () => {
  // gpt-image-2.5-sunburst: $5 / 1M text input, $8 / 1M image input, $30 / 1M image output.
  const cost = aiCost("gpt-image-2.5-sunburst", { input_tokens: 1_500, output_tokens: 4_000, input_tokens_details: { text_tokens: 300, image_tokens: 1_200 } });
  close(cost?.input, (300 * 5 + 1_200 * 8) / 1e6);
  close(cost?.output, (4_000 * 30) / 1e6);
});

test("returns null for an unknown model or no usage", () => {
  assert.equal(aiCost("some-new-model", { input_tokens: 10, output_tokens: 10 }), null);
  assert.equal(aiCost("gpt-6.1-sol", null), null);
});
