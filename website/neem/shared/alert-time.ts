// Copied from src/shared/alert-time.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The four kinds of alert and how long one stays, the same in the app and on the website.

export type AlertKind = "success" | "error" | "warning" | "info";

const LEAST: Record<AlertKind, number> = { success: 3200, info: 4200, warning: 5500, error: 6500 };
const MOST = 12_000;

/**
 * How long an alert stays, in ms: its kind's time, or longer when there is more to read (French runs
 * long). A button adds time to reach it, and something that failed keeps its Try again the longest.
 */
export function alertTime({ kind, text, action }: { kind: AlertKind; text: string; action: boolean }) {
  if (kind === "error" && action) return MOST;
  const reading = 1500 + 60 * text.length;
  return Math.min(MOST, Math.max(LEAST[kind], reading) + (action ? 3000 : 0));
}

/** The time left once another alert waits behind it: enough to have been seen, or to press its button. */
export const timeWhenQueued = (duration: number, action: boolean) => Math.min(duration, action ? 5000 : 1800);
