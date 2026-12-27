// Server-only: import from API routes and Inngest functions, never from app screens.
import { eq, sql } from "drizzle-orm";

import type { MeResponse } from "@/lib/server/routes/me";
import { db } from "@/db";
import { users } from "@/db/schema";
import { clerk, isNotFound } from "@/lib/server/clerk";
import { readPlus } from "@/lib/server/entitlements";
import { accountColumns, decidePendingFreeCredit, emailHash } from "@/lib/server/free-credit";
import { parseArea, writeArea } from "@/shared/marketplace/area";

export type ClerkSnapshot = {
  profile: { email: string | null; firstName: string | null; lastName: string | null; imageUrl: string };
  /** Every verified address counts: a second email on the account can't earn a second credit. */
  verifiedEmailHashes: string[];
};

/** The user's current Clerk profile, or null when Clerk no longer has them. */
export async function readClerkUser(userId: string): Promise<ClerkSnapshot | null> {
  try {
    const user = await clerk.users.getUser(userId);
    const verified = user.emailAddresses.filter((e) => e.verification?.status === "verified");
    return {
      profile: {
        email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null,
        firstName: user.firstName,
        lastName: user.lastName,
        imageUrl: user.imageUrl,
      },
      verifiedEmailHashes: await Promise.all(verified.map((e) => emailHash(e.emailAddress))),
    };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

type AccountRow = { [K in keyof typeof accountColumns]: (typeof users.$inferSelect)[K] };

const PENDING_ACCOUNT: MeResponse = {
  freeCreditStatus: "pending",
  freeCredits: 0,
  faceModelId: null,
  area: null,
  cityId: null,
  freeSimulationCompletedAt: null,
  disclaimerAcceptedAt: null,
  isPro: false,
};

function toAccount(user: AccountRow | undefined, isPro: boolean): MeResponse {
  if (!user || user.deletedAt) return PENDING_ACCOUNT;
  const { deletedAt: _deletedAt, shownCities, ...fields } = user;
  return {
    ...fields,
    area: user.cityId && writeArea(parseArea([user.cityId, ...(shownCities ?? [])].join("."))),
    freeSimulationCompletedAt: user.freeSimulationCompletedAt?.toISOString() ?? null,
    disclaimerAcceptedAt: user.disclaimerAcceptedAt?.toISOString() ?? null,
    isPro,
  };
}

/**
 * Creates the user's row, or refreshes its profile; a new row starts with no credit (pending).
 * Returns the row's account columns, so callers don't need to read it again.
 */
export async function upsertUser(userId: string, profile: ClerkSnapshot["profile"], locale?: string) {
  const [row] = await db
    .insert(users)
    .values({ id: userId, ...profile, locale: locale ?? null })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        ...profile,
        locale: sql`coalesce(excluded.locale, ${users.locale})`,
        updatedAt: sql`now()`,
      },
    })
    .returning(accountColumns);
  return row;
}

/**
 * Clerk → Neon in one go (POST /api/me): the profile, then the free credit decision (only while it
 * is still pending), and returns the account. Safe to run alongside the Inngest sync the Clerk
 * webhook starts: both writes are idempotent, and the credit is decided once.
 *
 * Sign-in waits on this, so it keeps round trips down: Plus is read alongside Clerk, the upsert
 * returns the account, and a returning user (credit already decided) needs nothing more.
 * Returns null when Clerk no longer has the user.
 */
export async function syncUser(userId: string, locale?: string): Promise<MeResponse | null> {
  const [clerkUser, isPro] = await Promise.all([readClerkUser(userId), readPlus(userId)]);
  if (!clerkUser) return null;
  const row = await upsertUser(userId, clerkUser.profile, locale);
  if (row.freeCreditStatus !== "pending" || row.deletedAt) return toAccount(row, isPro);

  const decided = await decidePendingFreeCredit(userId, clerkUser.verifiedEmailHashes);
  // Null: another sync (the webhook's) decided it first. Read what it wrote.
  return decided ? toAccount(decided, isPro) : readAccount(userId);
}

/** The signed-in user's account as the app sees it ("pending" until the row and credit exist). */
export async function readAccount(userId: string): Promise<MeResponse> {
  const [[user], isPro] = await Promise.all([
    db.select(accountColumns).from(users).where(eq(users.id, userId)),
    readPlus(userId),
  ]);
  return toAccount(user, isPro);
}
