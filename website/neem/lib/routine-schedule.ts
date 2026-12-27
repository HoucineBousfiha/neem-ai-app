// Copied from src/lib/routine-schedule.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Product routines: what a routine is, when its tasks are due, and which configurations are valid.
// Shared by the app, the API routes and the Inngest functions, so it imports nothing (Node's test
// runner loads it directly). Dates are the user's local calendar days as "YYYY-MM-DD" keys.

export const SLOTS = ["morning", "evening"] as const;
export type Slot = (typeof SLOTS)[number];

/**
 * "label" follows the product's usage plan (see LabelDirections); "custom" is chosen weekdays;
 * "daily" is every day, kept only for routines saved before it left the setup screen.
 */
export const FREQUENCIES = ["label", "daily", "custom"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

/** The choices the setup screen offers: the product's plan, or the user's own days. */
export const CHOOSABLE_FREQUENCIES = ["label", "custom"] as const satisfies readonly Frequency[];

export type RoutineStatus = "active" | "paused";

/** A local calendar day, e.g. "2026-10-13". */
export type DateKey = string;

/** Weekdays as Date.getDay() numbers: 0 is Sunday, 6 is Saturday. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/**
 * The product's usage plan, worked out by product analysis: the label's directions when they are
 * printed and legible (basis "label"), else what the AI recommends for the product's type and
 * actives (basis "product"). Products analyzed before plans existed fall back to their category.
 */
export type LabelDirections = {
  /** How many days a week to use the product (7 is every day). */
  timesPerWeek: number;
  /** Times of day the plan names, when it names any. */
  times?: Slot[];
  /** Where the plan comes from; absent on older plans. */
  basis?: "label" | "product";
};

export type RoutineConfig = {
  morning: boolean;
  evening: boolean;
  frequency: Frequency;
  /** Days chosen for the "custom" frequency; empty otherwise. */
  weekdays: number[];
  /** Reminder times, in minutes after local midnight (480 is 08:00); null for no reminder. */
  morningReminder: number | null;
  eveningReminder: number | null;
};

/** The reminder time a routine has for a time of day, or null. */
export function reminderOf(config: Pick<RoutineConfig, "morningReminder" | "eveningReminder">, slot: Slot) {
  return slot === "morning" ? config.morningReminder : config.eveningReminder;
}

/** The config field holding a time of day's reminder. */
export const reminderKey = (slot: Slot): "morningReminder" | "eveningReminder" =>
  slot === "morning" ? "morningReminder" : "eveningReminder";

/** A saved routine, as far as scheduling needs it. */
export type ScheduledRoutine = RoutineConfig & {
  id: string;
  status: RoutineStatus;
  startsOn: DateKey;
  /** First day without tasks while paused; days before it keep their schedule and history. */
  pausedOn: DateKey | null;
  label: LabelDirections | null;
};

export type Task = { routineId: string; slot: Slot };

/** Starting choices for a new routine: mornings, as the label says, a morning reminder at 08:00. */
export const DEFAULT_ROUTINE_CONFIG: RoutineConfig = {
  morning: true,
  evening: false,
  frequency: "label",
  weekdays: [],
  morningReminder: 8 * 60,
  eveningReminder: null,
};

/** Reminder times a new reminder starts at: 08:00 for mornings, 20:00 for evenings. */
export const DEFAULT_REMINDER_MINUTES: Record<Slot, number> = { morning: 8 * 60, evening: 20 * 60 };

// ---- Dates -------------------------------------------------------------------------------------

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day written as "YYYY-MM-DD". */
export function isDateKey(value: unknown): value is DateKey {
  if (typeof value !== "string") return false;
  const match = DATE_KEY.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value;
}

/** The device's local calendar day. */
export function toDateKey(date: Date): DateKey {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Calendar arithmetic runs in UTC, so daylight-saving changes never skip or repeat a day.
const utc = (key: DateKey) => new Date(`${key}T00:00:00Z`);

export function addDays(key: DateKey, days: number): DateKey {
  const date = utc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** How long a product's journey is: what its simulation shows. */
export const JOURNEY_DAYS = 90;
/** The day of the journey a routine is on (0 the day it starts); null before it and once it is over. */
export function journeyDay(startsOn: DateKey, today: DateKey): number | null {
  const day = Math.round((Date.parse(today) - Date.parse(startsOn)) / 86_400_000);
  return day >= 0 && day <= JOURNEY_DAYS ? day : null;
}

export function weekdayOf(key: DateKey): Weekday {
  return utc(key).getUTCDay() as Weekday;
}

/** The seven days of the week containing `key`, starting on `firstDay` (0 Sunday, 1 Monday…). */
export function weekOf(key: DateKey, firstDay = 1): DateKey[] {
  const start = addDays(key, -((weekdayOf(key) - firstDay + 7) % 7));
  return WEEKDAYS.map((i) => addDays(start, i));
}

// ---- Label directions --------------------------------------------------------------------------

/** True when the label says the product is for every day. */
export function labelAllowsDaily(label: LabelDirections | null) {
  return label !== null && label.timesPerWeek >= 7;
}

/**
 * The weekdays a "follow the label" routine uses: every day, or the label's number of days spread
 * evenly through the week from Monday (3 a week is Monday, Wednesday and Friday).
 */
export function labelWeekdays(label: LabelDirections): number[] {
  const times = Math.max(1, Math.min(7, Math.round(label.timesPerWeek)));
  if (times === 7) return [...WEEKDAYS];
  return Array.from({ length: times }, (_, i) => (1 + Math.floor((i * 7) / times)) % 7).sort((a, b) => a - b);
}

/** Reads a usage plan from the AI's answer or a stored row; null when its shape is wrong. */
export function parseUsagePlan(input: unknown): LabelDirections | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  if (typeof raw.timesPerWeek !== "number" || !Number.isFinite(raw.timesPerWeek)) return null;
  const times = Array.isArray(raw.times) ? SLOTS.filter((slot) => (raw.times as unknown[]).includes(slot)) : [];
  return {
    timesPerWeek: Math.max(1, Math.min(7, Math.round(raw.timesPerWeek))),
    times,
    basis: raw.basis === "label" ? "label" : "product",
  };
}

/**
 * A plan from the product category alone, for products analyzed before plans existed (or named
 * without a photo): common practice for each type of product.
 */
export function categoryUsagePlan(category: string | null): LabelDirections {
  const plan = (timesPerWeek: number, times: Slot[]): LabelDirections => ({ timesPerWeek, times, basis: "product" });
  switch (category) {
    case "sunscreen":
      return plan(7, ["morning"]);
    case "cleanser":
      return plan(7, ["morning", "evening"]);
    case "exfoliant":
      return plan(2, ["evening"]);
    case "mask":
      return plan(2, ["evening"]);
    case "spot_treatment":
    case "face_oil":
      return plan(7, ["evening"]);
    default:
      return plan(7, []);
  }
}

/**
 * The plan a routine's "label" frequency schedules: the one saved with it (the AI's), else the
 * catalog product's directions, else what suits its category, so following the product always works.
 */
export function routinePlan(
  usagePlan: LabelDirections | null,
  productDirections: LabelDirections | null,
  category: string | null,
): LabelDirections {
  return usagePlan ?? productDirections ?? categoryUsagePlan(category);
}

// ---- Validation --------------------------------------------------------------------------------

export type RoutineConfigError =
  /** Neither morning nor evening is selected. */
  | "no_time"
  /** "I'll choose my schedule" without any day. */
  | "no_weekdays"
  /** A reminder for a time of day the routine doesn't use. */
  | "reminder_unused_time";

/** Checks a configuration: at least one time of day, a day for a custom schedule, reminders on used times. */
export function validateRoutineConfig(config: RoutineConfig): RoutineConfigError[] {
  const errors: RoutineConfigError[] = [];
  if (!config.morning && !config.evening) errors.push("no_time");
  if (config.frequency === "custom" && config.weekdays.length === 0) errors.push("no_weekdays");
  if (SLOTS.some((slot) => reminderOf(config, slot) !== null && !config[slot])) errors.push("reminder_unused_time");
  return errors;
}

const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (options as readonly string[]).includes(value);

/** Reads a configuration from an untrusted request body; null when its shape is wrong. */
export function parseRoutineConfig(input: unknown): RoutineConfig | null {
  if (typeof input !== "object" || input === null) return null;
  const {
    morning,
    evening,
    frequency,
    weekdays = [],
    morningReminder = null,
    eveningReminder = null,
  } = input as Record<string, unknown>;
  if (typeof morning !== "boolean" || typeof evening !== "boolean") return null;
  if (!isOneOf(FREQUENCIES, frequency)) return null;
  if (!Array.isArray(weekdays) || weekdays.length > 7) return null;
  if (!weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)) return null;
  const isTime = (value: unknown): value is number | null =>
    value === null || (Number.isInteger(value) && Number(value) >= 0 && Number(value) < 24 * 60);
  if (!isTime(morningReminder) || !isTime(eveningReminder)) return null;
  return {
    morning,
    evening,
    frequency,
    // Days only mean something for a custom schedule; keep them unique and in order.
    weekdays: frequency === "custom" ? [...new Set(weekdays as number[])].sort((a, b) => a - b) : [],
    morningReminder,
    eveningReminder,
  };
}

// ---- Schedule ----------------------------------------------------------------------------------

/** The weekdays a routine's frequency uses (empty when it follows a plan that isn't known). */
export function routineWeekdays(routine: Pick<ScheduledRoutine, "frequency" | "weekdays" | "label">): number[] {
  switch (routine.frequency) {
    case "daily":
      return [...WEEKDAYS];
    case "custom":
      return routine.weekdays;
    case "label":
      return routine.label ? labelWeekdays(routine.label) : [];
  }
}

/** True when the routine has tasks on `date`: on or after its start, not paused, on one of its days. */
export function isRoutineDue(routine: ScheduledRoutine, date: DateKey) {
  if (date < routine.startsOn) return false;
  if (routine.status === "paused" && (routine.pausedOn === null || date >= routine.pausedOn)) return false;
  return routineWeekdays(routine).includes(weekdayOf(date));
}

/** The times of day a routine is due on `date`, morning first. */
export function dueSlots(routine: ScheduledRoutine, date: DateKey): Slot[] {
  if (!isRoutineDue(routine, date)) return [];
  return SLOTS.filter((slot) => routine[slot]);
}

/** Every task due on `date`, morning tasks before evening ones. */
export function dueTasks(routines: ScheduledRoutine[], date: DateKey): Task[] {
  return SLOTS.flatMap((slot) =>
    routines
      .filter((routine) => dueSlots(routine, date).includes(slot))
      .map((routine) => ({ routineId: routine.id, slot })),
  );
}

export const completionKey = (routineId: string, date: DateKey, slot: Slot) => `${routineId}|${date}|${slot}`;

/**
 * Routine adherence for one day: completed due tasks over due tasks. `percent` is null on a day
 * with nothing due, so there is never a 0/0 or a misleading 0% or 100%.
 */
export function completionSummary(tasks: Task[], date: DateKey, completed: ReadonlySet<string>) {
  const done = tasks.filter((task) => completed.has(completionKey(task.routineId, date, task.slot))).length;
  const total = tasks.length;
  return { done, total, percent: total === 0 ? null : Math.round((done / total) * 100) };
}

/** A task left unticked this many minutes after its reminder time is overdue. */
export const OVERDUE_AFTER_MINUTES = 1;

/**
 * Today's tasks that are overdue at `nowMinutes` (minutes since local midnight): a reminder time
 * passed by OVERDUE_AFTER_MINUTES and the task still not ticked. Tasks without a reminder have no
 * time to be late for, and other days have none (past days are simply missed, future ones upcoming).
 */
export function overdueTasks(
  routines: (Pick<RoutineConfig, "morningReminder" | "eveningReminder"> & { id: string })[],
  tasks: Task[],
  date: DateKey,
  today: DateKey,
  nowMinutes: number,
  completed: ReadonlySet<string>,
): Task[] {
  if (date !== today) return [];
  return tasks.filter((task) => {
    if (completed.has(completionKey(task.routineId, date, task.slot))) return false;
    const routine = routines.find((r) => r.id === task.routineId);
    const at = routine ? reminderOf(routine, task.slot) : null;
    return at !== null && nowMinutes >= at + OVERDUE_AFTER_MINUTES;
  });
}

// ---- Reminders ---------------------------------------------------------------------------------

/** The local calendar day and minute of the day at `now` in an IANA time zone. */
export function localClock(now: Date, timeZone: string): { date: DateKey; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** True for a time zone name the runtime knows, e.g. "Africa/Casablanca". */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Notification category of reminders: iOS and Android show its snooze buttons. */
export const REMINDER_CATEGORY = "routine-reminder";
/** Android notification channel of reminders (also the iOS thread that groups them). */
export const REMINDER_CHANNEL = "reminders";
/** The snooze buttons. The iOS app handles them natively (modules/neem-reminders): keep both in sync. */
export const SNOOZE_ACTIONS = [
  { id: "snooze-15", minutes: 15 },
  { id: "snooze-60", minutes: 60 },
] as const;

/** How late a reminder may still go out after its time (the sender runs every minute). */
export const REMINDER_GRACE_MINUTES = 10;

/**
 * The times of day whose reminder should go out at this local time: each reminder's time has come
 * (within the grace window), and the task it reminds of is due that day. A routine can have a
 * morning and an evening reminder. Never across midnight: a late 23:55 reminder isn't sent the next day.
 */
export function dueReminders(routine: ScheduledRoutine, clock: { date: DateKey; minutes: number }): Slot[] {
  const due = dueSlots(routine, clock.date);
  return due.filter((slot) => {
    const minutes = reminderOf(routine, slot);
    if (minutes === null) return false;
    const late = clock.minutes - minutes;
    return late >= 0 && late < REMINDER_GRACE_MINUTES;
  });
}

// ---- Requests ----------------------------------------------------------------------------------
// Checks the API routes apply to what the app sends (and the Inngest functions apply again).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** The UTC calendar day of `now`: the server's "today". */
export const utcDateKey = (now: Date) => now.toISOString().slice(0, 10);

/**
 * A day the app may send as the user's today: real, and within a day of the server's date either
 * way (time zones run from UTC−12 to UTC+14).
 */
export function isPlausibleToday(date: unknown, now = new Date()): date is DateKey {
  if (!isDateKey(date)) return false;
  const today = utcDateKey(now);
  return date >= addDays(today, -1) && date <= addDays(today, 1);
}

/** A task can be ticked on a day the routine is due, up to the user's today (never in the future). */
export function canCompleteTask(routine: ScheduledRoutine, date: DateKey, slot: Slot, now = new Date()) {
  return date <= addDays(utcDateKey(now), 1) && routine[slot] && isRoutineDue(routine, date);
}

const cleanText = (value: unknown, max: number) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
};

/**
 * A product the app names itself (no analyzed catalog product yet): a name, and optionally a brand
 * and category. It identifies the product among the user's routines by brand and name.
 */
export function parseNamedProduct(input: unknown) {
  if (typeof input !== "object" || input === null) return null;
  const body = input as Record<string, unknown>;
  const name = cleanText(body.name, 120);
  const brand = body.brand == null ? null : cleanText(body.brand, 80);
  const category = body.category == null ? null : cleanText(body.category, 80);
  if (!name || (body.brand != null && !brand) || (body.category != null && !category)) return null;
  return { name, brand, category, key: `named:${[brand, name].filter(Boolean).join(" ").toLowerCase()}` };
}

/** "Mark done / not done": a request id, a real day, a time of day and the new state. */
export function parseTaskRequest(input: unknown) {
  if (typeof input !== "object" || input === null) return null;
  const { requestId, date, slot, completed } = input as Record<string, unknown>;
  if (!isUuid(requestId) || !isDateKey(date) || !isOneOf(SLOTS, slot) || typeof completed !== "boolean") return null;
  return { requestId, date, slot, completed };
}

const LOCALES = ["en", "fr", "ar"] as const;
const PLATFORMS = ["ios", "android"] as const;

/** A device registration for reminders: its FCM token, platform, app language and time zone. */
export function parseDeviceRequest(input: unknown) {
  if (typeof input !== "object" || input === null) return null;
  const { token, platform, locale, timeZone } = input as Record<string, unknown>;
  if (typeof token !== "string" || token.length < 20 || token.length > 4096 || /\s/.test(token)) return null;
  if (!isOneOf(PLATFORMS, platform) || !isOneOf(LOCALES, locale) || !isTimeZone(timeZone)) return null;
  return { token, platform, locale, timeZone };
}
