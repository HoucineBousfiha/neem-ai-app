/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { featuresFor, parseInventory } from "./reference-inventory.ts";
import { targetsFor } from "./simulation-plan.ts";
import { chipsProfile } from "./skin-profile.ts";

const inventory = parseInventory({
  features: [
    { concern: "acne", area: "cheeks", count: 8, visibility: 40, description: "red papules on the left cheek" },
    { concern: "excess_oil", area: "forehead", count: null, visibility: 60, description: "shine across the forehead" },
    { concern: "excess_oil", area: "nose", count: null, visibility: 50, description: "shine on the nose bridge" },
    { concern: "warts", area: "chin", count: 1, visibility: 50, description: "x" },
    { concern: "redness", area: "t_zone", count: null, visibility: 50, description: "x" },
    { concern: "dark_spots", area: "cheeks", count: 3, visibility: 4, description: "barely visible marks" },
  ],
})!;

describe("reference inventory", () => {
  it("keeps known concerns and concrete areas, and numbers the features", () => {
    assert.deepEqual(inventory.features.map((f) => f.id), ["f1", "f2", "f3", "f4"]);
  });

  it("finds a T-zone concern on its parts, and ignores features too faint to edit", () => {
    assert.deepEqual(featuresFor(inventory, "excess_oil", ["t_zone"]).map((f) => f.area), ["forehead", "nose"]);
    assert.deepEqual(featuresFor(inventory, "dark_spots", ["cheeks"]), []);
  });

  it("falls back to where the face shows a concern when the user named another area", () => {
    assert.deepEqual(featuresFor(inventory, "acne", ["forehead"]).map((f) => f.area), ["cheeks"]);
  });

  it("fades whole items once the plan reaches one, and dims them all before that", () => {
    const [acne] = chipsProfile(["acne"]);
    const early = targetsFor(inventory, acne, 0.06)[0];
    assert.deepEqual([early.fadeCount, early.count, early.before, early.after], [null, null, 40, 38]);
    assert.equal(targetsFor(inventory, acne, 0.5)[0].fadeCount, 4);
    const [oil] = chipsProfile(["excess_oil"]);
    const shine = targetsFor(inventory, oil, 0.3)[0];
    assert.deepEqual([shine.fadeCount, shine.before, shine.after], [null, 60, 42]);
  });
});
