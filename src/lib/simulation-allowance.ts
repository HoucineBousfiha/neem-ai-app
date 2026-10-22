// Neem Plus's daily simulations, shared by the server (which enforces them) and the app (which
// shows them). Pure: no database, no clock of its own.

/** New simulations a Neem Plus member can start in any 24 hours. */
export const PLUS_DAILY_SIMULATIONS = 5;
/**
 * The window is rolling, not a calendar day: each simulation frees its slot 24 hours after it
 * started. Nothing depends on the phone's clock or time zone, so it can't be shifted from the app.
 */
export const ALLOWANCE_WINDOW_MS = 24 * 60 * 60 * 1000;

export type SimulationAllowance = {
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
    limit,
    used,
    remaining: Math.max(0, limit - used),
    nextAt: used > 0 ? new Date(counting[0] + ALLOWANCE_WINDOW_MS).toISOString() : null,
  };
}
