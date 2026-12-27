// The daily simulations (one free for everyone, more with Neem Plus), shared by the server (which enforces them) and the app (which
// shows them). Pure: no database, no clock of its own.

/** New simulations a Neem Plus member can start in any 24 hours. */
export const PLUS_DAILY_SIMULATIONS = 5;
/**
 * The window is rolling, not a calendar day: each simulation frees its slot 24 hours after it
 * started. Nothing depends on the phone's clock or time zone, so it can't be shifted from the app.
 */
export const ALLOWANCE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** What every account can simulate for free each day (PLAN.md 7.15), with a Neem product or a photo. */
export const FREE_DAILY_SIMULATIONS = 1;

export type SimulationAllowance = {
  /** free: the day is Morocco's calendar day. plus: any 24 hours. */
  plan: "free" | "plus";
  limit: number;
  /** Simulations that count right now (started within the window, not failed). */
  used: number;
  remaining: number;
  /** When the oldest of them frees its slot (ISO); null when none counts. */
  nextAt: string | null;
};

/**
 * The allowance from the start times of the member's counting simulations (started with Neem
 * Plus, not failed: a failed one gives its slot back). Older starts are ignored.
 */
export function allowanceFrom(starts: Date[], now: Date, limit = PLUS_DAILY_SIMULATIONS): SimulationAllowance {
  const since = now.getTime() - ALLOWANCE_WINDOW_MS;
  const counting = starts.map((d) => d.getTime()).filter((t) => t > since).sort((a, b) => a - b);
  const used = counting.length;
  return {
    plan: "plus",
    limit,
    used,
    remaining: Math.max(0, limit - used),
    nextAt: used > 0 ? new Date(counting[0] + ALLOWANCE_WINDOW_MS).toISOString() : null,
  };
}

const MOROCCO = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Casablanca", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });

/** How far Morocco's clock is ahead of UTC at a moment (on UTC all year since September 2026; read from the clock data, in case that changes). */
function offsetAt(at: number) {
  const part = Object.fromEntries(MOROCCO.formatToParts(at).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - Math.floor(at / 1000) * 1000;
}

/** Morocco's next midnight: when a new free simulation arrives. */
export function nextFreeDay(now: Date): Date {
  const local = new Date(now.getTime() + offsetAt(now.getTime()));
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
  const guess = midnight - offsetAt(now.getTime());
  return new Date(midnight - offsetAt(guess));
}

/** The free simulations left today, from how many started today and didn't fail. */
export function freeAllowanceFrom(usedToday: number, now: Date, limit = FREE_DAILY_SIMULATIONS): SimulationAllowance {
  return { plan: "free", limit, used: usedToday, remaining: Math.max(0, limit - usedToday), nextAt: usedToday > 0 ? nextFreeDay(now).toISOString() : null };
}
