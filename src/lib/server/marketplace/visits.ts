// The shape of browsing history and its checks, apart from the database (history.ts) so tests can run them.

/** Product and shop addresses share one shape. */
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
export const isSlug = (value: unknown): value is string => typeof value === "string" && SLUG.test(value);

/** Visits kept of each kind, newest first. */
export const MAX_HISTORY = 100;

export type HistoryKind = "products" | "shops";
/** A product or shop that was opened, and when it last was (milliseconds). */
export type Visit = { slug: string; at: number };

/** A list of visits from a request body, or null when it isn't one. A time ahead of now becomes now. */
export function parseVisits(value: unknown, now: number): Visit[] | null {
  if (!Array.isArray(value) || value.length > MAX_HISTORY) return null;
  const visits = new Map<string, Visit>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) return null;
    const { slug, at } = entry as Record<string, unknown>;
    if (!isSlug(slug) || typeof at !== "number" || !Number.isFinite(at) || at < 0) return null;
    const time = Math.min(Math.round(at), now);
    if (time > (visits.get(slug)?.at ?? -1)) visits.set(slug, { slug, at: time });
  }
  return [...visits.values()].sort((a, b) => b.at - a.at);
}
