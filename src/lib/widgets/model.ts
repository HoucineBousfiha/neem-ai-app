// Home screen and lock screen widgets: what they show, worked out from the same records as the app
// (routines, their ticks, saved simulations), and where their taps lead. The app writes a snapshot;
// the iOS and Android renderers only read it. Imports nothing from React Native, so Node's test
// runner loads it directly.
import { addDays, completionKey, type DateKey, dueTasks, isUuid, type ScheduledRoutine, type Slot, toDateKey } from "../routine-schedule.ts";

// ---- Taps -----------------------------------------------------------------------------------------

/** Where a widget tap leads. Opened by the app (src/app/+native-intent.tsx), never by the widget itself. */
export type WidgetIntent =
  | { kind: "home" }
  /** Signed out: straight to sign-in (src/app/+native-intent.tsx routes it, as nothing waits on the account). */
  | { kind: "signin" }
  /** A product's routine (its photo, schedule and edits): what the product shelf on Home opens. */
  | { kind: "routine"; routineId: string }
  | { kind: "assistant" }
  | { kind: "scan" }
  | { kind: "history" }
  | { kind: "simulation"; simulationId: string }
  | { kind: "report" };

const KINDS = ["home", "signin", "routine", "assistant", "scan", "history", "simulation", "report"] as const;

/** The app's URL scheme (app.json `scheme`). */
export const WIDGET_SCHEME = "neemaiapp";

/** The link a widget opens: `neemaiapp://widget/<kind>`, with `?id=` for a routine or simulation. */
export function widgetUrl(intent: WidgetIntent): string {
  const id = intent.kind === "routine" ? intent.routineId : intent.kind === "simulation" ? intent.simulationId : null;
  return `${WIDGET_SCHEME}://widget/${intent.kind}${id ? `?id=${id}` : ""}`;
}

/**
 * The intent behind a widget link, or null for any other link. Accepts the full URL or the path
 * Expo Router hands over (`/widget/scan`, `widget/scan`). Ids must be UUIDs: a link is only a hint
 * of where to go, never trusted beyond that.
 */
export function parseWidgetUrl(url: string): WidgetIntent | null {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?widget\/([a-z]+)\/?(?:\?(.*))?$/i.exec(url.trim());
  if (!match) return null;
  const kind = match[1].toLowerCase();
  if (!(KINDS as readonly string[]).includes(kind)) return null;
  const id = new URLSearchParams(match[2] ?? "").get("id");
  switch (kind as (typeof KINDS)[number]) {
    case "routine":
      return isUuid(id) ? { kind: "routine", routineId: id } : { kind: "home" };
    case "simulation":
      return isUuid(id) ? { kind: "simulation", simulationId: id } : { kind: "history" };
    default:
      return { kind } as WidgetIntent;
  }
}

// ---- Snapshot -------------------------------------------------------------------------------------

/** One task as the widget lists it: a product to use on a day, at a time of day. */
export type WidgetStep = {
  routineId: string;
  date: DateKey;
  slot: Slot;
  name: string;
  brand: string | null;
  /** A local file (the product photo, copied for widgets), or null when there is no photo. */
  image: string | null;
};

/** A saved simulation as the widget shows it: its Day 0 and Day 90 as local files. */
export type WidgetSimulation = {
  id: string;
  productName: string | null;
  productBrand: string | null;
  createdAt: string;
  before: string | null;
  after: string | null;
};

/**
 * Everything the widgets show, written by the app whenever it has fresh records. `userId` is null
 * when signed out: then nothing private is kept, only the signed-out state.
 */
export type WidgetSnapshot = {
  version: 1;
  userId: string | null;
  /** When the records were read from the server (ms). */
  updatedAt: number;
  hasRoutines: boolean;
  /** Tasks due on the days the snapshot covers (today and tomorrow, local days), morning first. */
  days: { date: DateKey; steps: WidgetStep[] }[];
  /** Ticked tasks on those days, as completion keys. */
  completed: string[];
  /** The latest saved simulations, newest first. */
  simulations: WidgetSimulation[];
  /** The Neem symbol as local files, for light and dark (null until downloaded once). */
  logo?: WidgetLogo;
  /** Signed out: the leaf photo behind the welcome, per widget shape, for light and dark (null until downloaded once). */
  backdrop?: WidgetBackdrop;
};

/** The widget shapes the backdrop is cropped for: small (square), medium (wide), large (a little taller than wide). */
export type BackdropShape = "square" | "wide" | "tall";
export type WidgetBackdrop = Record<BackdropShape, WidgetLogo>;

/** A brand image as local files for light and dark: the Neem symbol, the signed-out backdrop. */
export type WidgetLogo = { light: string | null; dark: string | null };

/** How many saved simulations the widgets keep (one shown, one more as history on larger sizes). */
export const WIDGET_SIMULATIONS = 2;

/** Days the snapshot covers, from today: past midnight the widget can still show the new day. */
const DAYS_AHEAD = 2;

type RoutineRecord = ScheduledRoutine & { productName: string; productBrand: string | null };

/** The tasks due today and tomorrow, with each product's widget photo (by routine id). */
export function snapshotDays(routines: RoutineRecord[], today: DateKey, images: ReadonlyMap<string, string>) {
  const byId = new Map(routines.map((routine) => [routine.id, routine]));
  return Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((date) => ({
    date,
    steps: dueTasks(routines, date).map(({ routineId, slot }): WidgetStep => {
      const routine = byId.get(routineId)!;
      return {
        routineId,
        date,
        slot,
        name: routine.productName,
        brand: routine.productBrand,
        image: images.get(routineId) ?? null,
      };
    }),
  }));
}

export const signedOutSnapshot = (logo?: WidgetLogo, backdrop?: WidgetBackdrop, now = Date.now()): WidgetSnapshot => ({
  version: 1,
  userId: null,
  updatedAt: now,
  hasRoutines: false,
  days: [],
  completed: [],
  simulations: [],
  logo,
  backdrop,
});

/**
 * `value` with every null left out, at any depth. iOS widget props are kept in the App Group's
 * UserDefaults, which can't hold null: a timeline with one is never saved, and the widget keeps
 * showing the last one (another account's, after sign-out). The widgets read a missing value as null.
 */
export function withoutNulls<T>(value: T): T {
  if (Array.isArray(value)) return value.filter((item) => item !== null).map(withoutNulls) as T;
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== null && item !== undefined)
      .map(([key, item]) => [key, withoutNulls(item)]),
  ) as T;
}

export function isWidgetSnapshot(value: unknown): value is WidgetSnapshot {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Partial<WidgetSnapshot>;
  return s.version === 1 && Array.isArray(s.days) && Array.isArray(s.completed) && Array.isArray(s.simulations);
}

// ---- Daily Routine --------------------------------------------------------------------------------

/** Mornings show until this hour; then the evening's tasks. */
export const EVENING_FROM_HOUR = 14;

export type RoutineStepView = WidgetStep & { key: string; done: boolean };

export type RoutineView =
  | { state: "signedOut" }
  | { state: "noRoutine" }
  /** The snapshot doesn't cover this day: the app hasn't been opened for a while. */
  | { state: "stale" }
  /** Routines exist, but nothing is due today. */
  | { state: "rest"; date: DateKey }
  | { state: "steps"; date: DateKey; slot: Slot; steps: RoutineStepView[]; done: number; total: number };

/**
 * What the Daily Routine widget shows at `now`: the morning's tasks until EVENING_FROM_HOUR, then
 * the evening's. When the morning has nothing due, or it's all ticked and the evening has tasks, it
 * moves on to the evening already; past noon with nothing due in the evening it keeps the morning,
 * so a day's only tasks stay in view. `toggled` holds ticks made on the widget that the server
 * doesn't have yet (they win over the snapshot).
 */
export function routineView(snapshot: WidgetSnapshot | null, now: Date, toggled: Readonly<Record<string, boolean>> = {}): RoutineView {
  if (!snapshot || snapshot.userId === null) return { state: "signedOut" };
  if (!snapshot.hasRoutines) return { state: "noRoutine" };
  const date = toDateKey(now);
  const day = snapshot.days.find((d) => d.date === date);
  if (!day) return { state: "stale" };
  if (day.steps.length === 0) return { state: "rest", date };

  const completed = new Set(snapshot.completed);
  const steps = day.steps.map((step): RoutineStepView => {
    const key = completionKey(step.routineId, step.date, step.slot);
    return { ...step, key, done: toggled[key] ?? completed.has(key) };
  });
  const of = (slot: Slot) => steps.filter((step) => step.slot === slot);
  const morning = of("morning");
  const evening = of("evening");
  const morningOver = morning.length === 0 || morning.every((step) => step.done);
  const slot: Slot = evening.length > 0 && (now.getHours() >= EVENING_FROM_HOUR || morningOver) ? "evening" : morning.length > 0 ? "morning" : "evening";
  const shown = slot === "morning" ? morning : evening;
  return { state: "steps", date, slot, steps: shown, done: shown.filter((step) => step.done).length, total: shown.length };
}

/**
 * When the Daily Routine widget's content changes on its own (iOS lays these out ahead as a
 * timeline): now, the evening switch, and the start of each further day the snapshot covers.
 */
export function routineTimeline(snapshot: WidgetSnapshot, now: Date): Date[] {
  const at = (date: DateKey, hour: number) => {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(y, m - 1, d, hour);
  };
  const times = [now];
  for (const { date } of snapshot.days) {
    for (const time of [at(date, 0), at(date, EVENING_FROM_HOUR)]) if (time > now) times.push(time);
  }
  // The day after the last one covered: the widget says to open Neem.
  const last = snapshot.days.at(-1);
  if (last) times.push(at(addDays(last.date, 1), 0));
  return times;
}
