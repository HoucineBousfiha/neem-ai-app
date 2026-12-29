// Server-only: the public catalog's answers, kept in this server's memory (src/shared/kept-copies.ts).
// A kept answer costs no trip to the database, not even the one that counts the caller; anything else
// is read while the caller is counted, not after.
import { type Copies, copyOf, keepCopy } from "@/shared/kept-copies";

import { error, noStore, publicBriefly } from "./http";
import { overRateLimit, RATE_LIMITS, tooManyRequests } from "./public-access";

/** The reader shows an old copy at once and reads again behind it (src/lib/marketplace/catalog.ts). */
export const KEPT_HEADER = "x-neem-kept";

const MAX_KEPT = 300;
/** The dev server and the API load this file more than once: one memory for all of them. */
const shared = globalThis as unknown as { __neemKeptPages?: Copies };
const copies = (shared.__neemKeptPages ??= new Map());

type Options = {
  /** What the answer depends on, all of it. */
  key: string;
  /** Null: there is nothing here (404), and it isn't kept. */
  read: () => Promise<unknown>;
  headers?: Record<string, string>;
  freshMs?: number;
};

/** Answers a public read. `?fresh=` (the reader was told of a change) and `?at=` always read again. */
export async function keptPage(request: Request, { key, read, headers = publicBriefly, freshMs }: Options) {
  const asked = new URL(request.url).searchParams;
  const now = Date.now();
  if (!asked.has("fresh") && !asked.has("at")) {
    const copy = copyOf<unknown>(copies, key, { now, freshMs, showsOld: request.headers.get(KEPT_HEADER) === "ok" });
    if (copy) return Response.json(copy.value, { headers: copy.old ? { ...noStore, [KEPT_HEADER]: "old" } : headers });
  }
  const [check, value] = await Promise.all([overRateLimit(request, RATE_LIMITS.catalog), read()]);
  if (value !== null) keepCopy(copies, key, value, now, MAX_KEPT);
  if (check.over) return tooManyRequests(check.retryAfter);
  return value === null ? error("not_found", 404) : Response.json(value, { headers });
}
