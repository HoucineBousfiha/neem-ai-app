/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PNG } from "pngjs";

import { alignment, blendPng, decodePng, type Decoded } from "./frame-blend.ts";

const W = 120;
const H = 140;

/** A textured "photo": soft stripes and blobs, so edges exist everywhere; `shift` moves it right. */
function photo(shift = 0, tint = 0): Decoded {
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x - shift;
      const v = 128 + 60 * Math.sin(u / 3) + 40 * Math.cos(y / 4 + u / 7);
      const i = (y * W + x) * 4;
      data[i] = Math.max(0, Math.min(255, v + tint));
      data[i + 1] = Math.max(0, Math.min(255, v * 0.8));
      data[i + 2] = Math.max(0, Math.min(255, v * 0.6));
      data[i + 3] = 255;
    }
  }
  return { width: W, height: H, data };
}

describe("frame blend", () => {
  it("finds how far an edit moved the photo, and refuses what it can't line up", () => {
    // The edit changes the skin's color a little, not where anything is.
    assert.deepEqual(alignment(photo(), photo(0, 12)), { aligned: true, dx: 0, dy: 0 });
    // Moved 2 px right: found, and undone when blending.
    assert.deepEqual(alignment(photo(), photo(2)), { aligned: true, dx: 2, dy: 0 });
    // Moved beyond the search, or another size: not blended.
    assert.equal(alignment(photo(), photo(9)).aligned, false);
    assert.equal(alignment(photo(), { width: W + 1, height: H, data: new Uint8Array((W + 1) * H * 4) }).aligned, false);
  });

  it("undoes the shift, so a moved edit blends without doubled edges", () => {
    const from = photo();
    const moved = photo(2, 40);
    const step = decodePng(blendPng(from, moved, 0.5, 2, 0));
    const lined = photo(0, 40);
    const i = 4 * (W * 60 + 50);
    assert.ok(Math.abs(step.data[i] - Math.round(from.data[i] * 0.5 + lined.data[i] * 0.5)) <= 1);
  });

  it("makes a step part of the way between the two photos, as a PNG", () => {
    const from = photo();
    const to = photo(0, 40);
    const step = decodePng(blendPng(from, to, 0.25));
    assert.equal(step.width, W);
    assert.equal(step.height, H);
    for (const i of [0, 4 * 37, 4 * (W * 70 + 60)]) {
      assert.equal(step.data[i], Math.round(from.data[i] * 0.75 + to.data[i] * 0.25));
    }
    // The ends are the photos themselves.
    assert.deepEqual(decodePng(blendPng(from, to, 0)).data, from.data);
    assert.deepEqual(decodePng(blendPng(from, to, 1)).data, to.data);
  });

  it("reads PNGs as written by the image model (RGBA)", () => {
    const png = new PNG({ width: 2, height: 1 });
    png.data.set([10, 20, 30, 255, 40, 50, 60, 255]);
    const decoded = decodePng(new Uint8Array(PNG.sync.write(png)));
    assert.deepEqual([...decoded.data], [10, 20, 30, 255, 40, 50, 60, 255]);
  });
});
