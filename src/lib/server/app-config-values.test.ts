import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { appConfigFrom, DEFAULT_APP_CONFIG, isValidValue, withBudget } from "./app-config-values.ts";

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

describe("withBudget", () => {
  it("pauses simulations only, from the moment the budget is reached", () => {
    assert.equal(withBudget(DEFAULT_APP_CONFIG, 24.99).simulationsPaused, false);
    const over = withBudget(DEFAULT_APP_CONFIG, 25);
    assert.deepEqual(over, { ...DEFAULT_APP_CONFIG, simulationsPaused: true, overDailyBudget: true });
  });

  it("opens again on a new day or with a higher budget", () => {
    assert.equal(withBudget(DEFAULT_APP_CONFIG, 0).simulationsPaused, false);
    assert.equal(withBudget({ ...DEFAULT_APP_CONFIG, dailyAiBudget: 40 }, 25).simulationsPaused, false);
  });

  it("keeps the owner's own pause when the budget is fine", () => {
    const own = withBudget({ ...DEFAULT_APP_CONFIG, simulationsPaused: true }, 0);
    assert.equal(own.simulationsPaused, true);
    assert.equal(own.overDailyBudget, false);
  });

  it("a budget of 0 pauses them before anything is spent", () => {
    assert.equal(withBudget({ ...DEFAULT_APP_CONFIG, dailyAiBudget: 0 }, 0).simulationsPaused, true);
  });
});
