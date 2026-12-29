// Copied from src/shared/kept-copies.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Answers remembered in a server's memory, for the API and the website. The database is an ocean away
// (about 130 ms a trip) and most visits ask what someone else just asked, so a copy near the reader is
// worth far more than a faster query. Pure: the caller does the reading. Only for what is the same for
// everyone (the catalog), never for an account's data, a cart or an order.

/** A copy younger than this is given as it is. */
export const FRESH_MS = 10_000;
/** An older one, up to this, only to a reader who shows it and reads again behind. */
export const OLD_MS = 10 * 60_000;

type Copy = { at: number; value: unknown };
export type Copies = Map<string, Copy>;

/**
 * The copy to give, or null when it must be read. `since`: the reader was told of a change then, so an
 * earlier copy won't do. `showsOld`: the reader reads again behind an old copy.
 */
export function copyOf<T>(copies: Copies, key: string, { now, since = 0, showsOld = false, freshMs = FRESH_MS }: { now: number; since?: number; showsOld?: boolean; freshMs?: number }): { value: T; old: boolean } | null {
  const found = copies.get(key);
  if (!found || found.at < since) return null;
  const age = now - found.at;
  if (age > (showsOld ? OLD_MS : freshMs)) return null;
  // The one asked for last is the last to go.
  copies.delete(key);
  copies.set(key, found);
  return { value: found.value as T, old: age > freshMs };
}

/** Keeps an answer, dated from when its reading began: one that began earlier never replaces it. */
export function keepCopy(copies: Copies, key: string, value: unknown, startedAt: number, max: number) {
  if ((copies.get(key)?.at ?? 0) > startedAt) return;
  copies.delete(key);
  copies.set(key, { at: startedAt, value });
  while (copies.size > max) copies.delete(copies.keys().next().value!);
}
