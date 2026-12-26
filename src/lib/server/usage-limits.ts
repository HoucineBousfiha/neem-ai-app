// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Rolling 24-hour limits on the paid AI readings a user asks for directly: product photos (front,
// label, typed name) and skin descriptions. Simulations have their own limits (simulations.ts);
// these keep the readings around them from being repeated without end, by a throwaway Free account
// or anyone else.
import { and, eq, gt, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { aiReads, shopMembers } from "@/db/schema";
import { getAppConfig } from "@/lib/server/app-config";
import { hasPlus } from "@/lib/server/entitlements";
import { ALLOWANCE_WINDOW_MS, allowanceFrom } from "@/lib/simulation-allowance";

export type ReadKind = "product" | "skin";

/**
 * A shop listing its products: photo readings per account (the AI Product Studio) and the photos
 * themselves, up to six a product. Enough for a long day of adding products.
 */
const LISTING_READS = 40;
const SHOP_UPLOADS = 300;

/** Why a reading didn't run: the limit (with when the next slot frees up), or readings are paused. */
export type ReadBlocked = { blocked: "read_limit"; nextAt: string | null } | { blocked: "ai_paused"; nextAt?: undefined };

/**
 * Takes one of the user's slots of `kind` for the rolling 24 hours, or says when the next frees
 * up. Taken before the work it pays for, so parallel requests can't all slip under the limit.
 */
async function takeSlot(userId: string, kind: ReadKind | "listing" | "upload", limits: { free: number; plus: number }): Promise<{ slotId: string } | ReadBlocked> {
  const starts = await db
    .select({ at: aiReads.createdAt })
    .from(aiReads)
    .where(and(eq(aiReads.userId, userId), eq(aiReads.kind, kind), gt(aiReads.createdAt, sql`now() - interval '1 day'`)));
  // Plus is only looked up once the Free limit is reached: it may ask RevenueCat.
  const limit = starts.length >= limits.free && limits.plus !== limits.free && (await hasPlus(userId)) ? limits.plus : limits.free;
  if (starts.length >= limit) {
    return { blocked: "read_limit", nextAt: allowanceFrom(starts.map((s) => s.at), new Date(), limit).nextAt };
  }
  const [slot] = await db.insert(aiReads).values({ userId, kind }).returning({ id: aiReads.id });
  return { slotId: slot.id };
}

/**
 * Runs one paid reading when readings aren't paused and the user has a slot left (the limits are
 * in app_config), else says why not. The slot is given back when the call throws.
 */
export async function paidRead<T>(userId: string, kind: ReadKind | "listing", read: () => Promise<T>): Promise<{ value: T } | ReadBlocked> {
  const config = await getAppConfig();
  if (config.readingsPaused) return { blocked: "ai_paused" };
  const slot = await takeSlot(userId, kind, kind === "listing" ? { free: LISTING_READS, plus: LISTING_READS } : config.readLimits[kind]);
  if ("blocked" in slot) return slot;
  try {
    return { value: await read() };
  } catch (err) {
    await db.delete(aiReads).where(eq(aiReads.id, slot.slotId)).catch(() => {});
    throw err;
  }
}

/**
 * One signed photo upload (ImageKit storage and bandwidth). Each product reading takes at most two
 * photos (front and label), so twice its limit leaves every reading its photos while one account
 * can't fill the storage. Not when readings are paused: the photo couldn't be read anyway. A shop's
 * team has its own, higher limit, and still uploads while readings are paused: it adds products.
 */
export async function uploadSlot(userId: string): Promise<{ ok: true } | ReadBlocked> {
  const config = await getAppConfig();
  const member = await db.select({ shopId: shopMembers.shopId }).from(shopMembers).where(eq(shopMembers.userId, userId)).limit(1);
  if (member.length > 0) {
    const slot = await takeSlot(userId, "upload", { free: SHOP_UPLOADS, plus: SHOP_UPLOADS });
    return "blocked" in slot ? slot : { ok: true };
  }
  if (config.readingsPaused) return { blocked: "ai_paused" };
  const { free, plus } = config.readLimits.product;
  const slot = await takeSlot(userId, "upload", { free: free * 2, plus: plus * 2 });
  return "blocked" in slot ? slot : { ok: true };
}

/** Slots older than the window no longer count: deleted nightly (trim-scan-photos). */
export async function sweepOldReads() {
  const swept = await db
    .delete(aiReads)
    .where(lt(aiReads.createdAt, new Date(Date.now() - 2 * ALLOWANCE_WINDOW_MS)))
    .returning({ id: aiReads.id });
  return swept.length;
}
