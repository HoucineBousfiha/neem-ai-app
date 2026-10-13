// Server-only: import from API routes and Inngest functions, never from app screens.
import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { entitlements, users } from "@/db/schema";
import { fetchPlusStatus, revenueCatConfigured } from "@/lib/server/revenuecat";

/** Purchase details from a RevenueCat webhook event; the REST API doesn't return them on the customer. */
export type PurchaseDetails = {
  productId?: string | null;
  period?: "yearly" | "monthly" | null;
  store?: string | null;
  environment?: string | null;
};

const isActive = (row: { isPro: boolean; expiresAt: Date | null }) =>
  row.isPro && (row.expiresAt === null || row.expiresAt.getTime() > Date.now());

// After a period ends, RevenueCat can take a while to record the renewal (and its webhook can be
// late or lost). Account reads keep asking RevenueCat for this long after the end…
const RENEWAL_WINDOW_MS = 24 * 60 * 60 * 1000;
// …but at most this often per user, so a lapsed subscriber costs a handful of API calls, not one per read.
const RECHECK_EVERY_MS = 2 * 60 * 1000;

/**
 * Asks RevenueCat for the user's current Plus status and writes it to the mirror. Returns null when
 * the user isn't in Neon (e.g. a webhook for an id that never signed in to this environment).
 */
export async function refreshEntitlement(userId: string, details: PurchaseDetails = {}) {
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!user) return null;

  const status = await fetchPlusStatus(userId);
  // Only overwrite purchase details the event actually carries.
  const known = Object.fromEntries(Object.entries(details).filter(([, value]) => value != null));
  const values = {
    isPro: status.isPro,
    // Without Plus, keep the end of the last period: readPlus uses it to watch for a late renewal.
    ...(status.isPro && { expiresAt: status.expiresAt }),
    ...known,
    updatedAt: sql`now()`,
  };

  await db
    .insert(entitlements)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: entitlements.userId, set: values });
  return status;
}

/**
 * Plus for every account read: the mirror, which costs one query. When a Plus period has ended
 * recently, it also asks RevenueCat (throttled), because the renewal can be recorded after the
 * period's end and its webhook can come late. A renewal is then picked up on the next read; a real
 * lapse stays Free, and the checks stop once the window has passed.
 */
export async function readPlus(userId: string) {
  const [row] = await db
    .select({ isPro: entitlements.isPro, expiresAt: entitlements.expiresAt, updatedAt: entitlements.updatedAt })
    .from(entitlements)
    .where(eq(entitlements.userId, userId));
  if (!row) return false;
  if (isActive(row)) return true;
  if (!revenueCatConfigured || !row.expiresAt) return false;

  const now = Date.now();
  const endedAt = row.expiresAt.getTime();
  const recentlyEnded = endedAt <= now && now - endedAt < RENEWAL_WINDOW_MS;
  // The first read after the end always checks; later ones wait for the throttle.
  const due = row.isPro || now - row.updatedAt.getTime() >= RECHECK_EVERY_MS;
  if (!recentlyEnded || !due) return false;

  try {
    return (await refreshEntitlement(userId))?.isPro ?? false;
  } catch (err) {
    // RevenueCat unreachable: the expiry stands; a later read or the webhook tries again.
    console.error("Plus re-check after expiry failed:", err);
    return false;
  }
}

/**
 * Plus for gated actions (starting a simulation): the mirror, and when it says no, RevenueCat
 * itself. That covers the seconds between a purchase and its webhook.
 */
export async function hasPlus(userId: string) {
  if (await readPlus(userId)) return true;
  if (!revenueCatConfigured) return false;
  const status = await refreshEntitlement(userId);
  return status?.isPro ?? false;
}

/**
 * "yearly" or "monthly" for a purchase: from the product id when it says so (Test Store periods
 * renew in minutes, so dates mislead there), else from the length of the billing period.
 */
export function purchasePeriod(
  productId?: string | null,
  purchasedAtMs?: number | null,
  expiresAtMs?: number | null,
): "yearly" | "monthly" | null {
  const id = productId?.toLowerCase() ?? "";
  if (/year|annual|p1y/.test(id)) return "yearly";
  if (/month|p1m/.test(id)) return "monthly";
  if (!purchasedAtMs || !expiresAtMs) return null;
  return (expiresAtMs - purchasedAtMs) / 86_400_000 > 45 ? "yearly" : "monthly";
}
