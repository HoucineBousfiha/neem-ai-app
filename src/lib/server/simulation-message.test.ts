/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isSimulationReadyData } from "../push-shared.ts";
import { simulationReadyMessage, simulationReadyText } from "./simulation-message.ts";

const sim = { id: "3f6c1d2e-0000-4000-8000-000000000001", productName: "Niacinamide 10% + Zinc 1%" };

describe("simulationReadyMessage", () => {
  it("speaks the device's language, with the product when known", () => {
    assert.match(simulationReadyText("fr", sim.productName).body, /Niacinamide 10% \+ Zinc 1%/);
    assert.notEqual(simulationReadyText("ar", null).title, simulationReadyText("en", null).title);
    assert.equal(simulationReadyText("xx", null).title, simulationReadyText("en", null).title);
  });

  it("iOS: an alert carrying the simulation to open", () => {
    const message = simulationReadyMessage({ token: "t", platform: "ios", locale: "en" }, sim);
    const payload = (message.apns as { payload: { aps: { alert: { title: string } }; body: unknown } }).payload;
    assert.ok(payload.aps.alert.title);
    assert.ok(isSimulationReadyData(payload.body));
    assert.equal((payload.body as { simulationId: string }).simulationId, sim.id);
  });

  it("couldn't finish: its own text in each language, still opening the simulation", () => {
    for (const locale of ["en", "fr", "ar"]) {
      assert.notEqual(simulationReadyText(locale, sim.productName, true).title, simulationReadyText(locale, sim.productName).title);
    }
    const message = simulationReadyMessage({ token: "t", platform: "android", locale: "fr" }, { ...sim, failed: true });
    assert.ok(isSimulationReadyData(message.data));
    const data = message.data as Record<string, string>;
    assert.equal(data.failed, "1");
    assert.equal(data.title, simulationReadyText("fr", null, true).title);
  });

  it("Android: data only, with its text, for the app to show", () => {
    const message = simulationReadyMessage({ token: "t", platform: "android", locale: "en" }, sim);
    assert.equal(message.apns, undefined);
    assert.ok(isSimulationReadyData(message.data));
    const data = message.data as Record<string, string>;
    assert.ok(data.title && data.body);
  });
});
