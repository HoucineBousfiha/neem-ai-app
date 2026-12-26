// Server-only: import from API routes and Inngest functions, never from app screens.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { batchDb, db } from "@/db";
import { freeCreditClaims, users } from "@/db/schema";
import { emailDomain, trackEvent } from "@/lib/server/events";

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

  const decided = await decidePendingFreeCredit(userId, emailHashes);
  return decided?.freeCreditStatus === "granted" ? "granted" : decided ? "ineligible" : "already-decided";
}

/** The columns the app's account is built from: what the sign-in sync reads and returns. */
export const accountColumns = {
  freeCreditStatus: users.freeCreditStatus,
  freeCredits: users.freeCredits,
  faceModelId: users.faceModelId,
  cityId: users.cityId,
  freeSimulationCompletedAt: users.freeSimulationCompletedAt,
  disclaimerAcceptedAt: users.disclaimerAcceptedAt,
  deletedAt: users.deletedAt,
};

/**
 * decideFreeCredit for an account the caller just read as pending, in two round trips (sign-in
 * waits on it). Returns the decided account's columns, or null when another run decided it first.
 */
export async function decidePendingFreeCredit(userId: string, emailHashes: string[]) {
  const hashes = [...new Set(emailHashes)];
  const eligible = hashes.length > 0 && (await claimEmails(userId, hashes));

  const status = eligible ? "granted" : "ineligible";
  const decide = batchDb
    .update(users)
    .set({
      freeCreditStatus: status,
      freeCreditDecidedAt: sql`now()`,
      ...(eligible && { freeCredits: sql`${users.freeCredits} + 1` }),
      updatedAt: sql`now()`,
    })
    .where(and(eq(users.id, userId), eq(users.freeCreditStatus, "pending")))
    .returning({ ...accountColumns, email: users.email });

  let row;
  if (eligible || hashes.length === 0) {
    [row] = await decide;
  } else {
    // This account gets no credit, so drop the claims it just took: the table only records grants.
    const [rows] = await batchDb.batch([
      decide,
      batchDb
        .delete(freeCreditClaims)
        .where(and(eq(freeCreditClaims.userId, userId), inArray(freeCreditClaims.emailHash, hashes))),
    ]);
    [row] = rows;
  }
  if (!row) return null;
  // Decided once per account, so this is the sign-up. "ineligible" is a returning email.
  await trackEvent(userId, "signed_up", { freeCredit: row.freeCreditStatus, emailDomain: emailDomain(row.email) }, `signed_up:${userId}`);
  const { email: _email, ...account } = row;
  return account;
}

/**
 * Claims every address for the account and reports whether it owns them all, in one statement:
 * the insert returns the addresses it took, the select those claimed before (with their owner).
 * An address claimed by a run that committed during the statement is in neither; it's read again.
 */
async function claimEmails(userId: string, hashes: string[]) {
  const { rows } = await db.execute<{ email_hash: string; user_id: string }>(sql`
    with taken as (
      insert into ${freeCreditClaims} (email_hash, user_id)
      values ${sql.join(
        hashes.map((hash) => sql`(${hash}, ${userId})`),
        sql`, `,
      )}
      on conflict do nothing
      returning email_hash, user_id
    )
    select email_hash, user_id from taken
    union all
    select email_hash, user_id from ${freeCreditClaims} where ${inArray(freeCreditClaims.emailHash, hashes)}
  `);
  const owners = new Map(rows.map((row) => [row.email_hash, row.user_id]));

  if (hashes.some((hash) => !owners.has(hash))) {
    const claims = await db
      .select({ emailHash: freeCreditClaims.emailHash, userId: freeCreditClaims.userId })
      .from(freeCreditClaims)
      .where(inArray(freeCreditClaims.emailHash, hashes));
    for (const claim of claims) owners.set(claim.emailHash, claim.userId);
  }
  return hashes.every((hash) => owners.get(hash) === userId);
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
  const used = await db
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
    )
    .returning({ id: users.id });
  if (used.length > 0) await trackEvent(userId, "free_credit_used", {}, `free_credit_used:${userId}`);
}
