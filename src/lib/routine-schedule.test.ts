/// <reference types="node" />
// Run with `npm test` (Node's test runner; Node strips the types).
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addDays,
  canCompleteTask,
  categoryUsagePlan,
  completionKey,
  completionSummary,
  DEFAULT_ROUTINE_CONFIG,
  dueSlots,
  dueTasks,
  isDateKey,
  isPlausibleToday,
  dueReminders,
  isRoutineDue,
  isTimeZone,
  journeyDay,
  labelWeekdays,
  overdueTasks,
  localClock,
  parseDeviceRequest,
  parseNamedProduct,
  parseRoutineConfig,
  parseUsagePlan,
  parseTaskRequest,
  type RoutineConfig,
  type ScheduledRoutine,
  validateRoutineConfig,
  weekdayOf,
  weekOf,
} from "./routine-schedule.ts";

// 2026-10-12 is a Monday.
const MONDAY = "2026-10-12";
const REQUEST_ID = "6f1c2b0e-8a4d-4c4e-9a51-3f0d7e2a9b11";

const config = (change: Partial<RoutineConfig> = {}): RoutineConfig => ({
  morning: true,
  evening: false,
  frequency: "daily",
  weekdays: [],
  morningReminder: 8 * 60,
  eveningReminder: null,
  ...change,
});

const routine = (change: Partial<ScheduledRoutine> = {}): ScheduledRoutine => ({
  ...config(),
  id: "serum",
  status: "active",
  startsOn: MONDAY,
  pausedOn: null,
  label: null,
  ...change,
});

describe("dates", () => {
  it("accepts real calendar days only", () => {
    assert.equal(isDateKey("2026-10-13"), true);
    assert.equal(isDateKey("2026-02-30"), false);
    assert.equal(isDateKey("2026-1-3"), false);
    assert.equal(isDateKey(20261013), false);
  });

  it("adds days across months, years and daylight-saving changes", () => {
    assert.equal(addDays("2026-10-31", 1), "2026-11-01");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-29", 1), "2026-03-30"); // Europe springs forward
    assert.equal(addDays(MONDAY, -7), "2026-10-05");
  });

  it("builds Monday-first weeks", () => {
    assert.equal(weekdayOf(MONDAY), 1);
    assert.deepEqual(weekOf("2026-10-18"), [
      "2026-10-12",
      "2026-10-13",
      "2026-10-14",
      "2026-10-15",
      "2026-10-16",
      "2026-10-17",
      "2026-10-18",
    ]);
  });
});

describe("routine configuration", () => {
  it("accepts morning only, evening only, and both", () => {
    assert.deepEqual(validateRoutineConfig(config({ morning: true, evening: false })), []);
    assert.deepEqual(validateRoutineConfig(config({ morning: false, evening: true, morningReminder: null, eveningReminder: 1200 })), []);
    assert.deepEqual(validateRoutineConfig(config({ morning: true, evening: true })), []);
  });

  it("requires a time of day", () => {
    assert.ok(validateRoutineConfig(config({ morning: false, evening: false, morningReminder: null })).includes("no_time"));
  });

  it("requires at least one day for a custom schedule", () => {
    assert.ok(validateRoutineConfig(config({ frequency: "custom", weekdays: [] })).includes("no_weekdays"));
    assert.deepEqual(validateRoutineConfig(config({ frequency: "custom", weekdays: [1, 4] })), []);
  });

  it("starts new routines on the product's plan, mornings, with a morning reminder", () => {
    assert.deepEqual(
      { morning: DEFAULT_ROUTINE_CONFIG.morning, evening: DEFAULT_ROUTINE_CONFIG.evening, frequency: DEFAULT_ROUTINE_CONFIG.frequency, morningReminder: DEFAULT_ROUTINE_CONFIG.morningReminder, eveningReminder: DEFAULT_ROUTINE_CONFIG.eveningReminder },
      { morning: true, evening: false, frequency: "label", morningReminder: 480, eveningReminder: null },
    );
    assert.deepEqual(validateRoutineConfig(DEFAULT_ROUTINE_CONFIG), []);
  });

  it("checks each reminder against its time of day", () => {
    assert.deepEqual(validateRoutineConfig(config({ morning: true, morningReminder: 480 })), []);
    assert.deepEqual(validateRoutineConfig(config({ morning: true, morningReminder: null })), []);
    assert.deepEqual(validateRoutineConfig(config({ morning: true, evening: false, eveningReminder: 1200 })), [
      "reminder_unused_time",
    ]);
    // Both times, both reminders.
    assert.deepEqual(
      validateRoutineConfig(config({ morning: true, evening: true, morningReminder: 480, eveningReminder: 1200 })),
      [],
    );
  });

  it("parses request bodies strictly", () => {
    assert.equal(parseRoutineConfig(null), null);
    assert.equal(parseRoutineConfig({ ...config(), morning: "yes" }), null);
    assert.equal(parseRoutineConfig({ ...config(), frequency: "hourly" }), null);
    assert.equal(parseRoutineConfig({ ...config(), eveningReminder: "20:00" }), null);
    assert.equal(parseRoutineConfig({ ...config({ frequency: "custom" }), weekdays: [7] }), null);
    assert.equal(parseRoutineConfig({ ...config({ frequency: "custom" }), weekdays: [1.5] }), null);
    assert.deepEqual(parseRoutineConfig({ ...config({ frequency: "custom" }), weekdays: [5, 1, 5] })?.weekdays, [1, 5]);
    // Days only belong to custom schedules.
    assert.deepEqual(parseRoutineConfig({ ...config({ frequency: "daily" }), weekdays: [1] })?.weekdays, []);
  });
});

describe("usage plans", () => {
  it("reads the AI's plan strictly, clamping days and dropping unknown times", () => {
    assert.equal(parseUsagePlan(null), null);
    assert.equal(parseUsagePlan({ timesPerWeek: "3" }), null);
    assert.deepEqual(parseUsagePlan({ timesPerWeek: 3, times: ["evening", "noon"], basis: "label" }), {
      timesPerWeek: 3,
      times: ["evening"],
      basis: "label",
    });
    assert.deepEqual(parseUsagePlan({ timesPerWeek: 12, times: [] }), { timesPerWeek: 7, times: [], basis: "product" });
  });

  it("falls back to the product category", () => {
    assert.deepEqual(categoryUsagePlan("sunscreen"), { timesPerWeek: 7, times: ["morning"], basis: "product" });
    assert.equal(categoryUsagePlan("exfoliant").timesPerWeek, 2);
    assert.deepEqual(categoryUsagePlan(null), { timesPerWeek: 7, times: [], basis: "product" });
  });
});

describe("label directions", () => {
  it("spreads the label's days through the week", () => {
    assert.deepEqual(labelWeekdays({ timesPerWeek: 7 }), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(labelWeekdays({ timesPerWeek: 3 }), [1, 3, 5]);
    assert.deepEqual(labelWeekdays({ timesPerWeek: 2 }), [1, 4]);
    assert.deepEqual(labelWeekdays({ timesPerWeek: 1 }), [1]);
  });
});

describe("date-based schedule", () => {
  it("has no tasks before the start date", () => {
    assert.equal(isRoutineDue(routine(), addDays(MONDAY, -1)), false);
    assert.equal(isRoutineDue(routine(), MONDAY), true);
  });

  it("keeps going after the simulation's day 90", () => {
    assert.equal(isRoutineDue(routine(), addDays(MONDAY, 91)), true);
    assert.equal(isRoutineDue(routine(), addDays(MONDAY, 400)), true);
  });

  it("follows custom days", () => {
    const r = routine({ frequency: "custom", weekdays: [1, 3] });
    assert.deepEqual(weekOf(MONDAY).map((day) => isRoutineDue(r, day)), [true, false, true, false, false, false, false]);
  });

  it("follows verified label days, and schedules nothing from an unknown label", () => {
    const r = routine({ frequency: "label", label: { timesPerWeek: 3 } });
    assert.deepEqual(weekOf(MONDAY).map((day) => isRoutineDue(r, day)), [true, false, true, false, true, false, false]);
    assert.equal(isRoutineDue(routine({ frequency: "label", label: null }), MONDAY), false);
  });

  it("splits morning and evening", () => {
    assert.deepEqual(dueSlots(routine({ morning: true, evening: true }), MONDAY), ["morning", "evening"]);
    assert.deepEqual(dueSlots(routine({ morning: false, evening: true }), MONDAY), ["evening"]);
  });

  it("stops tasks from the pause day but keeps the days before it", () => {
    const r = routine({ status: "paused", pausedOn: addDays(MONDAY, 3) });
    assert.equal(isRoutineDue(r, addDays(MONDAY, 2)), true);
    assert.equal(isRoutineDue(r, addDays(MONDAY, 3)), false);
    assert.equal(isRoutineDue(r, addDays(MONDAY, 30)), false);
  });

  it("lists each product's own tasks, morning first", () => {
    const routines = [
      routine({ id: "serum", morning: true, evening: true }),
      routine({ id: "retinol", morning: false, evening: true, frequency: "custom", weekdays: [2] }),
      routine({ id: "spf", morning: true, startsOn: addDays(MONDAY, 1) }),
    ];
    assert.deepEqual(dueTasks(routines, MONDAY), [
      { routineId: "serum", slot: "morning" },
      { routineId: "serum", slot: "evening" },
    ]);
    assert.deepEqual(dueTasks(routines, addDays(MONDAY, 1)), [
      { routineId: "serum", slot: "morning" },
      { routineId: "spf", slot: "morning" },
      { routineId: "serum", slot: "evening" },
      { routineId: "retinol", slot: "evening" },
    ]);
  });
});

describe("completion percentage", () => {
  const tasks = dueTasks([routine({ morning: true, evening: true }), routine({ id: "spf" })], MONDAY);

  it("is completed due tasks over due tasks", () => {
    assert.deepEqual(completionSummary(tasks, MONDAY, new Set()), { done: 0, total: 3, percent: 0 });
    const done = new Set([completionKey("serum", MONDAY, "morning"), completionKey("spf", MONDAY, "morning")]);
    assert.deepEqual(completionSummary(tasks, MONDAY, done), { done: 2, total: 3, percent: 67 });
  });

  it("ignores completions that aren't due that day", () => {
    const done = new Set([completionKey("serum", addDays(MONDAY, 1), "morning"), completionKey("other", MONDAY, "morning")]);
    assert.deepEqual(completionSummary(tasks, MONDAY, done), { done: 0, total: 3, percent: 0 });
  });

  it("has no percentage on a day with nothing due", () => {
    assert.deepEqual(completionSummary([], MONDAY, new Set()), { done: 0, total: 0, percent: null });
  });
});

describe("requests", () => {
  const now = new Date("2026-10-13T10:00:00Z");

  it("accepts the user's today within a day of the server's", () => {
    assert.equal(isPlausibleToday("2026-10-13", now), true);
    assert.equal(isPlausibleToday("2026-10-14", now), true); // UTC+14
    assert.equal(isPlausibleToday("2026-10-12", now), true); // UTC−12
    assert.equal(isPlausibleToday("2026-10-16", now), false);
    assert.equal(isPlausibleToday("not a date", now), false);
  });

  it("only completes due tasks, never in the future", () => {
    const r = routine({ frequency: "custom", weekdays: [1, 2], evening: false });
    assert.equal(canCompleteTask(r, "2026-10-13", "morning", now), true);
    assert.equal(canCompleteTask(r, "2026-10-13", "evening", now), false); // not one of its times
    assert.equal(canCompleteTask(r, "2026-10-14", "morning", now), false); // not one of its days
    assert.equal(canCompleteTask(r, "2026-10-19", "morning", now), false); // next week
    assert.equal(canCompleteTask(r, "2026-10-05", "morning", now), false); // before it started
  });

  it("rejects malformed task requests", () => {
    const valid = { requestId: REQUEST_ID, date: "2026-10-13", slot: "morning", completed: true };
    assert.deepEqual(parseTaskRequest(valid), valid);
    assert.equal(parseTaskRequest({ ...valid, requestId: "1" }), null);
    assert.equal(parseTaskRequest({ ...valid, date: "2026-13-01" }), null);
    assert.equal(parseTaskRequest({ ...valid, slot: "noon" }), null);
    assert.equal(parseTaskRequest({ ...valid, completed: "true" }), null);
    assert.equal(parseTaskRequest(null), null);
  });

  it("identifies a named product by brand and name, whatever the spacing or case", () => {
    const a = parseNamedProduct({ name: "Niacinamide  Serum ", brand: "Neem", category: "serum" });
    const b = parseNamedProduct({ name: "niacinamide serum", brand: "NEEM" });
    assert.equal(a?.name, "Niacinamide Serum");
    assert.equal(a?.key, b?.key);
    assert.notEqual(a?.key, parseNamedProduct({ name: "Retinol Serum", brand: "Neem" })?.key);
    assert.equal(parseNamedProduct({ name: "" }), null);
    assert.equal(parseNamedProduct({ name: "x".repeat(121) }), null);
    assert.equal(parseNamedProduct({ name: "Serum", brand: 3 }), null);
  });
});

describe("reminders", () => {
  it("reads the local day and time in each time zone", () => {
    const now = new Date("2026-10-13T23:30:00Z");
    assert.deepEqual(localClock(now, "UTC"), { date: "2026-10-13", minutes: 23 * 60 + 30 });
    assert.deepEqual(localClock(now, "Europe/Paris"), { date: "2026-10-14", minutes: 90 }); // UTC+2 (summer time)
    assert.deepEqual(localClock(now, "America/New_York"), { date: "2026-10-13", minutes: 19 * 60 + 30 });
    assert.deepEqual(localClock(now, "Asia/Kolkata"), { date: "2026-10-14", minutes: 5 * 60 }); // UTC+5:30
  });

  it("knows time zone names", () => {
    assert.equal(isTimeZone("Europe/Paris"), true);
    assert.equal(isTimeZone("Mars/Olympus"), false);
    assert.equal(isTimeZone(""), false);
  });

  it("is due from its time, for a few minutes, on days the task is due", () => {
    const r = routine({ morningReminder: 8 * 60 });
    assert.deepEqual(dueReminders(r, { date: MONDAY, minutes: 8 * 60 - 1 }), []);
    assert.deepEqual(dueReminders(r, { date: MONDAY, minutes: 8 * 60 }), ["morning"]);
    assert.deepEqual(dueReminders(r, { date: MONDAY, minutes: 8 * 60 + 9 }), ["morning"]);
    assert.deepEqual(dueReminders(r, { date: MONDAY, minutes: 8 * 60 + 10 }), []);
    assert.deepEqual(dueReminders(r, { date: addDays(MONDAY, -1), minutes: 8 * 60 }), []); // before the start
  });

  it("only reminds of tasks that are due", () => {
    const custom = routine({ frequency: "custom", weekdays: [1], morningReminder: 480 });
    assert.deepEqual(dueReminders(custom, { date: MONDAY, minutes: 480 }), ["morning"]);
    assert.deepEqual(dueReminders(custom, { date: addDays(MONDAY, 1), minutes: 480 }), []);
    const paused = routine({ status: "paused", pausedOn: MONDAY, morningReminder: 480 });
    assert.deepEqual(dueReminders(paused, { date: MONDAY, minutes: 480 }), []);
    assert.deepEqual(dueReminders(routine({ morningReminder: null }), { date: MONDAY, minutes: 480 }), []);
  });

  it("sends the morning and the evening reminder each at its own time", () => {
    const both = routine({ morning: true, evening: true, morningReminder: 480, eveningReminder: 21 * 60 });
    assert.deepEqual(dueReminders(both, { date: MONDAY, minutes: 480 }), ["morning"]);
    assert.deepEqual(dueReminders(both, { date: MONDAY, minutes: 21 * 60 + 2 }), ["evening"]);
    assert.deepEqual(dueReminders(both, { date: MONDAY, minutes: 12 * 60 }), []);
    // An evening reminder on a routine without evenings never goes out.
    assert.deepEqual(dueReminders(routine({ evening: false, eveningReminder: 1200 }), { date: MONDAY, minutes: 1200 }), []);
  });

  it("reads reminder times strictly", () => {
    assert.equal(parseRoutineConfig({ ...config(), morningReminder: undefined })?.morningReminder, null);
    assert.equal(parseRoutineConfig({ ...config(), morningReminder: 455 })?.morningReminder, 455);
    assert.equal(parseRoutineConfig({ ...config({ evening: true }), eveningReminder: 1200 })?.eveningReminder, 1200);
    assert.equal(parseRoutineConfig({ ...config(), morningReminder: 1440 }), null);
    assert.equal(parseRoutineConfig({ ...config(), morningReminder: 7.5 }), null);
    assert.equal(parseRoutineConfig({ ...config(), eveningReminder: "08:00" }), null);
  });

  it("checks device registrations", () => {
    const valid = { token: "f".repeat(40), platform: "ios", locale: "ar", timeZone: "Africa/Casablanca" };
    assert.deepEqual(parseDeviceRequest(valid), valid);
    assert.equal(parseDeviceRequest({ ...valid, token: "short" }), null);
    assert.equal(parseDeviceRequest({ ...valid, token: `${"f".repeat(30)} x` }), null);
    assert.equal(parseDeviceRequest({ ...valid, platform: "web" }), null);
    assert.equal(parseDeviceRequest({ ...valid, locale: "de" }), null);
    assert.equal(parseDeviceRequest({ ...valid, timeZone: "Nowhere/Land" }), null);
  });
});

describe("overdueTasks", () => {
  const routines = [
    { id: "a", morningReminder: 8 * 60, eveningReminder: null },
    { id: "b", morningReminder: null, eveningReminder: 20 * 60 },
  ];
  const tasks = [
    { routineId: "a", slot: "morning" as const },
    { routineId: "b", slot: "morning" as const },
    { routineId: "b", slot: "evening" as const },
  ];
  const day = "2026-10-19";

  it("is overdue one minute after the reminder, not at it", () => {
    assert.deepEqual(overdueTasks(routines, tasks, day, day, 8 * 60, new Set()), []);
    assert.deepEqual(overdueTasks(routines, tasks, day, day, 8 * 60 + 1, new Set()), [tasks[0]]);
  });

  it("skips ticked tasks and tasks without a reminder", () => {
    const done = new Set([completionKey("a", day, "morning")]);
    assert.deepEqual(overdueTasks(routines, tasks, day, day, 21 * 60, done), [tasks[2]]);
  });

  it("only applies to today", () => {
    assert.deepEqual(overdueTasks(routines, tasks, "2026-10-18", day, 23 * 60, new Set()), []);
  });
});

it("the journey counts from the first day, up to day 90", () => {
  assert.equal(journeyDay("2026-03-01", "2026-03-01"), 0);
  assert.equal(journeyDay("2026-03-01", "2026-05-30"), 90);
  assert.equal(journeyDay("2026-03-01", "2026-05-31"), null);
  assert.equal(journeyDay("2026-03-01", "2026-02-28"), null);
});
