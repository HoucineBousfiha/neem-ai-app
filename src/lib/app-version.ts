/**
 * Minimum app version: the server names the oldest store version that still works with it, per
 * platform, and older installs are asked to update instead of breaking quietly. Shared by the
 * `/api/app-version` route and the app.
 */

export type MinimumVersions = { ios: string | null; android: string | null };

/** "1.2.10" → [1, 2, 10]; null for anything that isn't dotted numbers. */
function parts(version: string): number[] | null {
  const trimmed = version.trim();
  if (!/^\d+(\.\d+)*$/.test(trimmed)) return null;
  return trimmed.split(".").map(Number);
}

/**
 * True when `installed` is older than `minimum`. Missing parts count as 0 ("1.2" = "1.2.0"). An
 * unreadable version on either side never blocks: a typo in the server's value must not lock
 * everyone out.
 */
export function isOlderThan(installed: string | null | undefined, minimum: string | null | undefined) {
  if (!installed || !minimum) return false;
  const a = parts(installed);
  const b = parts(minimum);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}
