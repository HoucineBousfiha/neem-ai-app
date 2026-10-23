/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { completionKey, DEFAULT_ROUTINE_CONFIG, type ScheduledRoutine } from "../routine-schedule.ts";
import { parseWidgetUrl, routineTimeline, routineView, signedOutSnapshot, snapshotDays, type WidgetSnapshot, widgetUrl, withoutNulls } from "./model.ts";

const ROUTINE_A = "11111111-1111-4111-8111-111111111111";
const ROUTINE_B = "22222222-2222-4222-8222-222222222222";
const SIMULATION = "33333333-3333-4333-8333-333333333333";

const routine = (id: string, slots: { morning: boolean; evening: boolean }, name: string) => ({
  ...DEFAULT_ROUTINE_CONFIG,
  ...slots,
  frequency: "daily" as const,
  id,
  status: "active" as const,
  startsOn: "2026-10-01",
  pausedOn: null,
  label: null,
  productName: name,
  productBrand: null,
}) satisfies ScheduledRoutine & { productName: string; productBrand: string | null };

function snapshot(completed: string[] = []): WidgetSnapshot {
  const routines = [routine(ROUTINE_A, { morning: true, evening: false }, "Serum"), routine(ROUTINE_B, { morning: false, evening: true }, "Retinol")];
  return {
    version: 1,
    userId: "user_1",
    updatedAt: 0,
    hasRoutines: true,
    days: snapshotDays(routines, "2026-10-21", new Map([[ROUTINE_A, "file:///serum.jpg"]])),
    completed,
    simulations: [],
  };
}

describe("widget links", () => {
  it("round-trips every intent", () => {
    for (const intent of [
      { kind: "home" },
      { kind: "signin" },
      { kind: "assistant" },
      { kind: "scan" },
      { kind: "history" },
      { kind: "report" },
      { kind: "routine", routineId: ROUTINE_A },
      { kind: "simulation", simulationId: SIMULATION },
    ] as const) {
      assert.deepEqual(parseWidgetUrl(widgetUrl(intent)), intent);
    }
  });

  it("reads the path Expo Router hands over", () => {
    assert.deepEqual(parseWidgetUrl("/widget/scan"), { kind: "scan" });
    assert.deepEqual(parseWidgetUrl("widget/report/"), { kind: "report" });
  });

  it("ignores other links and falls back when an id is not a UUID", () => {
    assert.equal(parseWidgetUrl("neemaiapp://home"), null);
    assert.equal(parseWidgetUrl("neemaiapp://widget/unknown"), null);
    assert.deepEqual(parseWidgetUrl("neemaiapp://widget/routine?id=../../x"), { kind: "home" });
    assert.deepEqual(parseWidgetUrl("neemaiapp://widget/simulation"), { kind: "history" });
  });
});

describe("routineView", () => {
  const morning = new Date(2026, 9, 21, 8);
  const evening = new Date(2026, 9, 21, 19);

  it("has no private data when signed out", () => {
    assert.deepEqual(routineView(null, morning), { state: "signedOut" });
    assert.deepEqual(routineView(signedOutSnapshot(), morning), { state: "signedOut" });
  });

  it("says when there is no routine", () => {
    assert.deepEqual(routineView({ ...snapshot(), hasRoutines: false, days: [] }, morning), { state: "noRoutine" });
  });

  it("shows the morning's tasks in the morning, the evening's later", () => {
    const am = routineView(snapshot(), morning);
    assert.equal(am.state === "steps" && am.slot, "morning");
    assert.equal(am.state === "steps" && am.steps[0].image, "file:///serum.jpg");
    const pm = routineView(snapshot(), evening);
    assert.equal(pm.state === "steps" && pm.slot, "evening");
    assert.equal(pm.state === "steps" && pm.steps[0].name, "Retinol");
  });

  it("moves on to the evening once the morning is done", () => {
    const view = routineView(snapshot([completionKey(ROUTINE_A, "2026-10-21", "morning")]), morning);
    assert.equal(view.state === "steps" && view.slot, "evening");
  });

  it("counts real ticks, with widget ticks taking precedence", () => {
    const key = completionKey(ROUTINE_A, "2026-10-21", "morning");
    const ticked = routineView(snapshot(), morning, { [key]: true });
    // The morning is done, so the evening shows; its own task is not ticked.
    assert.equal(ticked.state === "steps" && ticked.slot, "evening");
    const unticked = routineView(snapshot([key]), morning, { [key]: false });
    assert.ok(unticked.state === "steps" && unticked.slot === "morning" && unticked.done === 0 && unticked.total === 1);
  });

  it("covers tomorrow, then asks for a refresh", () => {
    assert.equal(routineView(snapshot(), new Date(2026, 9, 22, 8)).state, "steps");
    assert.deepEqual(routineView(snapshot(), new Date(2026, 9, 23, 8)), { state: "stale" });
  });

  it("calls a day with nothing due a rest day", () => {
    const rest = { ...snapshot(), days: [{ date: "2026-10-21", steps: [] }] };
    assert.deepEqual(routineView(rest, morning), { state: "rest", date: "2026-10-21" });
  });
});

describe("routineTimeline", () => {
  it("changes at the evening switch and at each new day", () => {
    const now = new Date(2026, 9, 21, 9);
    const times = routineTimeline(snapshot(), now).map((d) => [d.getDate(), d.getHours()]);
    assert.deepEqual(times, [
      [21, 9],
      [21, 14],
      [22, 0],
      [22, 14],
      [23, 0],
    ]);
  });
});

describe("withoutNulls", () => {
  it("leaves out nulls at any depth, keeping everything else", () => {
    const props = { userId: null, welcome: null, rtl: false, count: 0, title: "", latest: { before: "", earlier: null }, steps: [{ image: null, name: "Serum" }], tags: ["a", null] };
    assert.deepEqual(withoutNulls(props), { rtl: false, count: 0, title: "", latest: { before: "" }, steps: [{ name: "Serum" }], tags: ["a"] });
  });
});
