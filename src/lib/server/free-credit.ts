// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { freeCreditClaims, users } from "@/db/schema";

/**
 * One mailbox, one key: lowercase, no "+tag" (most providers deliver plus-addresses to the same
 * inbox), and for Gmail no dots and googlemail.com folded into gmail.com.
 */
export function normalizeEmail(raw: string) {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return email;
  let local = email.slice(0, at).split("+")[0];
  let domain = email.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replaceAll(".", "");
  return `${local}@${domain}`;
}

/** SHA-256 of the normalized address: claims outlive the account, the plain email doesn't. */
export async function emailHash(raw: string) {
  const bytes = new TextEncoder().encode(`neem-free-credit:${normalizeEmail(raw)}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Decision = "granted" | "ineligible" | "already-decided" | "missing-user";

/**
 * Gives the account its free credit unless one of its verified emails already got one.
 * Safe to retry and to run concurrently for different accounts sharing an email: the claim's
 * primary key decides who wins, and the final update only applies while the account is pending.
 */
export async function decideFreeCredit(userId: string, emailHashes: string[]): Promise<Decision> {
  const [user] = await db
    .select({ status: users.freeCreditStatus })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) return "missing-user";
  if (user.status !== "pending") return "already-decided";

  const hashes = [...new Set(emailHashes)];
  let eligible = hashes.length > 0;

  if (eligible) {
    await db
      .insert(freeCreditClaims)
      .values(hashes.map((hash) => ({ emailHash: hash, userId })))
      .onConflictDoNothing();
    const claims = await db
      .select({ userId: freeCreditClaims.userId })
      .from(freeCreditClaims)
      .where(inArray(freeCreditClaims.emailHash, hashes));
    eligible = claims.every((claim) => claim.userId === userId);

    if (!eligible) {
      // This account gets no credit, so drop the claims it just took: the table only records grants.
      await db
        .delete(freeCreditClaims)
        .where(and(eq(freeCreditClaims.userId, userId), inArray(freeCreditClaims.emailHash, hashes)));
    }
  }

  const status = eligible ? "granted" : "ineligible";
  await db
    .update(users)
    .set({
      freeCreditStatus: status,
      freeCreditDecidedAt: sql`now()`,
      ...(eligible && { freeCredits: sql`${users.freeCredits} + 1` }),
      updatedAt: sql`now()`,
    })
    .where(and(eq(users.id, userId), eq(users.freeCreditStatus, "pending")));

  return status;
}

/**
 * The free simulation flow (starting with the choose-model screen) is open while the credit is
 * unused and the flow hasn't been completed. Plus doesn't change this: once completed, the flow
 * never opens again, so a lapsed subscriber lands on Home as a Free user.
 */
export function hasFreeSimulation(user: {
  freeCreditStatus: string;
  freeCredits: number;
  freeSimulationCompletedAt: Date | null;
}) {
  return user.freeCreditStatus === "granted" && user.freeCredits > 0 && user.freeSimulationCompletedAt === null;
}

/**
 * The user saved their free simulation: close the onboarding flow and use the credit, in one
 * statement. Idempotent: retries and double taps change nothing after the first call, and the
 * credit can't go below zero. (The simulation pipeline will consume credits itself once it exists;
 * until then saving the result stands in for a successful simulation.)
 */
export async function completeFreeSimulation(userId: string) {
  await db
    .update(users)
    .set({
      freeSimulationCompletedAt: sql`now()`,
      freeCredits: sql`greatest(${users.freeCredits} - 1, 0)`,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(users.id, userId),
        isNull(users.deletedAt),
        isNull(users.freeSimulationCompletedAt),
        eq(users.freeCreditStatus, "granted"),
      ),
    );
}
