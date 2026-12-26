// When a downloaded app update may restart the app (src/lib/app-updates.tsx). Pure, so it is tested.

/** Back after at least this long, a fresh start is what people expect of an app anyway. */
export const AWAY_MS = 15 * 60_000;
/** On return to the app, ask for an update at most this often (Expo may rate limit checks). */
export const CHECK_EVERY_MS = 10 * 60_000;

// Tabs that keep nothing a restart would lose: the cart, favorites and history are saved on the
// device. Not Categories (its search and filters), nor any page opened on top (forms, checkout,
// a simulation).
const CALM_PATHS = new Set(["/home", "/basket", "/account"]);

export function canRestart({ pending, awayMs, pathname, busy }: {
  /** An update is downloaded and waiting. */
  pending: boolean;
  /** How long the app was in the background. */
  awayMs: number;
  pathname: string;
  /** Something is open or happening over the page: search, an alert, a tap. */
  busy: boolean;
}) {
  return pending && !busy && awayMs >= AWAY_MS && CALM_PATHS.has(pathname);
}

/** Whether to ask for an update on this return to the app. */
export function shouldCheck(now: number, lastCheck: number | null) {
  return lastCheck === null || now - lastCheck >= CHECK_EVERY_MS;
}
