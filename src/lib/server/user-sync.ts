// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, isNull, sql } from "drizzle-orm";

import type { MeResponse } from "@/app/api/me+api";
import { db } from "@/db";
import { users } from "@/db/schema";
import { clerk, isNotFound } from "@/lib/server/clerk";
import { readPlus } from "@/lib/server/entitlements";
import { decideFreeCredit, emailHash, hasFreeSimulation } from "@/lib/server/free-credit";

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

/** Creates the user's row, or refreshes its profile; a new row starts with no credit (pending). */
export async function upsertUser(userId: string, profile: ClerkSnapshot["profile"], locale?: string) {
  await db
    .insert(users)
    .values({ id: userId, ...profile, locale: locale ?? null })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        ...profile,
        locale: sql`coalesce(excluded.locale, ${users.locale})`,
        updatedAt: sql`now()`,
      },
    });
}

/**
 * Clerk → Neon in one go: the profile, then the free credit decision (only while it is still
 * pending). Safe to run alongside the Inngest sync the Clerk webhook starts: both writes are
 * idempotent, and the credit is decided once.
 */
export async function syncUser(userId: string, locale?: string) {
  const clerkUser = await readClerkUser(userId);
  if (!clerkUser) return "deleted" as const;
  await upsertUser(userId, clerkUser.profile, locale);
  return decideFreeCredit(userId, clerkUser.verifiedEmailHashes);
}

/** The signed-in user's account as the app sees it ("pending" until the row and credit exist). */
export async function readAccount(userId: string): Promise<MeResponse> {
  const [[user], isPro] = await Promise.all([
    db
      .select({
        freeCreditStatus: users.freeCreditStatus,
        freeCredits: users.freeCredits,
        faceModelId: users.faceModelId,
        freeSimulationCompletedAt: users.freeSimulationCompletedAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt))),
    readPlus(userId),
  ]);

  return user
    ? {
        ...user,
        freeSimulation: hasFreeSimulation(user),
        freeSimulationCompletedAt: user.freeSimulationCompletedAt?.toISOString() ?? null,
        isPro,
      }
    : {
        freeCreditStatus: "pending",
        freeCredits: 0,
        freeSimulation: false,
        faceModelId: null,
        freeSimulationCompletedAt: null,
        isPro: false,
      };
}
