// Copied from src/lib/server/marketplace/visits.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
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

/** A visit as a device keeps it: `unsent` until the signed-in account knows of it. */
export type Seen = Visit & { unsent?: true };

/**
 * What a signed-in device sends of its list. The rest came from the account: sent again, it would
 * bring back what was cleared on another device.
 */
export const unsent = (seen: Record<HistoryKind, readonly Seen[]>): Record<HistoryKind, Visit[]> => {
  const news = (visits: readonly Seen[]) => visits.filter((visit) => visit.unsent).map(({ slug, at }) => ({ slug, at }));
  return { products: news(seen.products), shops: news(seen.shops) };
};

/** The account's list becomes the device's, with what was opened here since the device sent its own. */
export function mergeAnswer(account: readonly Visit[], now: readonly Seen[], sent: readonly Seen[]): Seen[] {
  const later = now.filter((visit) => visit.unsent && !sent.some((other) => other.slug === visit.slug && other.at === visit.at));
  return [...later, ...account.filter((visit) => !later.some((other) => other.slug === visit.slug))].sort((a, b) => b.at - a.at).slice(0, MAX_HISTORY);
}
