import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { appConfigFrom, DEFAULT_APP_CONFIG, isValidValue } from "./app-config-values.ts";

describe("appConfigFrom", () => {
  it("keeps every default when nothing is stored", () => {
    assert.deepEqual(appConfigFrom([]), { config: DEFAULT_APP_CONFIG, ignored: [] });
  });

  it("applies valid rows over the defaults", () => {
    const { config } = appConfigFrom([
      { key: "simulationsPaused", value: true },
      { key: "plusDailySimulations", value: 3 },
      { key: "readLimits", value: { product: { free: 10, plus: 30 }, skin: { free: 2, plus: 8 } } },
    ]);
    assert.equal(config.simulationsPaused, true);
    assert.equal(config.plusDailySimulations, 3);
    assert.deepEqual(config.readLimits.product, { free: 10, plus: 30 });
    assert.equal(config.assistantPaused, false);
  });

  it("ignores unknown keys and invalid values, keeping the defaults", () => {
    const { config, ignored } = appConfigFrom([
      { key: "simulationsPaused", value: "yes" },
      { key: "plusDailySimulations", value: -1 },
      { key: "dayZeroDailyCap", value: 2.5 },
      { key: "readLimits", value: { product: { free: 10 } } },
      { key: "somethingElse", value: true },
    ]);
    assert.deepEqual(config, DEFAULT_APP_CONFIG);
    assert.deepEqual(ignored, ["simulationsPaused", "plusDailySimulations", "dayZeroDailyCap", "readLimits", "somethingElse"]);
  });
});

describe("isValidValue", () => {
  it("allows 0 as a limit (pauses that feature)", () => {
    assert.equal(isValidValue("dayZeroDailyCap", 0), true);
  });

  it("refuses null", () => {
    assert.equal(isValidValue("readLimits", null), false);
    assert.equal(isValidValue("assistantPaused", null), false);
  });
});
