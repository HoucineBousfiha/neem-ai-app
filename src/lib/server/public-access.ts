// Server-only: what routes open to guests need (PLAN.md 7.3). The marketplace lets visitors browse,
// fill a cart and order without an account, so a few routes skip Clerk. Those routes:
//   - read who is calling from a guest id the device made (never trusted for anything but grouping),
//   - are rate-limited per caller (a hash of the IP, never the IP itself),
//   - hand out order tokens whose SHA-256 alone is stored.
// CORS for the website (neemai.app) lives in cors.ts.

import { lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { rateLimits } from "@/db/schema";

import { error } from "./http";

/** The header the app and the website send with a guest's random id (see src/lib/guest-id.ts). */
export const GUEST_HEADER = "x-neem-guest";

const GUEST_ID = /^[A-Za-z0-9_-]{16,64}$/;

/** The device's guest id, or null when missing or malformed. It identifies a cart, never a person. */
export function guestIdOf(request: Request): string | null {
  const value = request.headers.get(GUEST_HEADER)?.trim();
  return value && GUEST_ID.test(value) ? value : null;
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Who is calling, for rate limits: the client IP (EAS Hosting runs on Cloudflare, which sets
 * cf-connecting-ip), hashed with a server secret so the table never holds an IP. Locally there is
 * no such header, so every local call shares one bucket.
 */
export async function callerKey(request: Request) {
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const salt = process.env.RATE_LIMIT_SALT ?? process.env.CLERK_SECRET_KEY ?? "";
  return (await sha256Hex(`${salt}:${ip}`)).slice(0, 32);
}

export type RateLimit = { name: string; limit: number; windowSeconds: number };

/** Limits for the guest routes. Generous for people, low enough to stop a script. */
export const RATE_LIMITS = {
  checkout: { name: "checkout", limit: 10, windowSeconds: 3600 },
  cartPricing: { name: "cart", limit: 240, windowSeconds: 3600 },
  orderLookup: { name: "order", limit: 120, windowSeconds: 3600 },
  // Reporting something (PLAN.md 7.11).
  report: { name: "report", limit: 20, windowSeconds: 3600 },
  dataCopy: { name: "data-copy", limit: 30, windowSeconds: 3600 },
  inviteLookup: { name: "invite", limit: 60, windowSeconds: 3600 },
  // Browsing (Home, product pages, search): a busy visitor opens a few hundred pages an hour.
  catalog: { name: "catalog", limit: 1500, windowSeconds: 3600 },
  // Searches read by the AI (not cached yet): over this, search uses the words alone.
  searchAi: { name: "search-ai", limit: 60, windowSeconds: 3600 },
} satisfies Record<string, RateLimit>;

/** Callers over a limit, and until when. */
const refused = new Map<string, number>();
const MAX_REFUSED = 1000;

/**
 * Counts this call in its fixed window and says whether it's over the limit. One upsert: safe under
 * concurrent calls. Rows are swept nightly (sweepRateLimits).
 */
export async function overRateLimit(request: Request, rule: RateLimit): Promise<{ over: false } | { over: true; retryAfter: number }> {
  const now = Date.now();
  const windowMs = rule.windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const key = `${rule.name}:${await callerKey(request)}`;
  // Refused already in this window: refused again without asking the database.
  const until = refused.get(key) ?? 0;
  if (until > now) return { over: true, retryAfter: Math.ceil((until - now) / 1000) };
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  if ((row?.count ?? 0) <= rule.limit) return { over: false };
  if (refused.size >= MAX_REFUSED) refused.clear();
  refused.set(key, windowStart.getTime() + windowMs);
  return { over: true, retryAfter: Math.ceil((windowStart.getTime() + windowMs - now) / 1000) };
}

/** 429 with Retry-After, for a caller over its limit. */
export const tooManyRequests = (retryAfter: number) =>
  Response.json({ error: "rate_limited", retryAfter }, { status: 429, headers: { "Retry-After": String(retryAfter) } });

/** Runs a guest route only when the caller is under its limit. */
export async function withRateLimit(request: Request, rule: RateLimit, run: () => Response | Promise<Response>) {
  const check = await overRateLimit(request, rule);
  return check.over ? tooManyRequests(check.retryAfter) : run();
}

/** The same for a route that only reads: it reads while the caller is counted, one trip to the database instead of two. */
export async function withRateLimitRead(request: Request, rule: RateLimit, run: () => Promise<Response>) {
  const [check, response] = await Promise.all([overRateLimit(request, rule), run()]);
  return check.over ? tooManyRequests(check.retryAfter) : response;
}

/** Deletes counters from windows that ended more than a day ago. */
export async function sweepRateLimits() {
  const rows = await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, sql`now() - interval '1 day'`))
    .returning({ key: rateLimits.key });
  return rows.length;
}

/**
 * A new order token: 32 random bytes as URL-safe base64. The guest keeps the token (in their order
 * link); the database keeps only hashOrderToken(token).
 */
export function newOrderToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const hashOrderToken = (token: string) => sha256Hex(`order:${token}`);

/** A shop invitation's token (made with newOrderToken) as stored: its hash only. */
export const hashInviteToken = (token: string) => sha256Hex(`invite:${token}`);

/** The key in a "copy of your data" link (made with newOrderToken) as stored: its hash only. */
export const hashDataCopyToken = (token: string) => sha256Hex(`data-copy:${token}`);

export const isOrderToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

/** A guest route was called without the device's guest id. */
export const missingGuest = () => error("guest_id_required", 400);
