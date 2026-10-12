import { sql } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { clerk, isNotFound } from "@/lib/server/clerk";
import { decideFreeCredit, emailHash } from "@/lib/server/free-credit";

import { inngest, userSyncRequested } from "../client";

export const syncClerkUser = inngest.createFunction(
  {
    id: "sync-clerk-user",
    triggers: [userSyncRequested],
    // Sign-in and the webhook often fire together; one run per user at a time keeps writes ordered.
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId, locale } = event.data;

    // Read Clerk at run time rather than trusting the event payload: retries and
    // out-of-order webhooks then always write the latest profile.
    const clerkUser = await step.run("fetch-clerk-user", async () => {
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
          // Every verified address counts: a second email on the account can't earn a second credit.
          verifiedEmailHashes: await Promise.all(verified.map((e) => emailHash(e.emailAddress))),
        };
      } catch (err) {
        if (isNotFound(err)) return null; // deleted before this run started
        throw err;
      }
    });
    if (!clerkUser) return { userId, skipped: "deleted in Clerk" };
    const { profile, verifiedEmailHashes } = clerkUser;

    await step.run("upsert-user", async () => {
      // New rows start with no credit; the next step grants it once the email is checked.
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
    });

    // Runs on every sync but only acts while the account is still pending.
    const freeCredit = await step.run("decide-free-credit", () => decideFreeCredit(userId, verifiedEmailHashes));

    return { userId, freeCredit };
  },
);
