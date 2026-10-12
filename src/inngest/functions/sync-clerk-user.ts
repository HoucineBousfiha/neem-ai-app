import { sql } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { clerk, isNotFound } from "@/lib/server/clerk";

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
    const profile = await step.run("fetch-clerk-user", async () => {
      try {
        const user = await clerk.users.getUser(userId);
        return {
          email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null,
          firstName: user.firstName,
          lastName: user.lastName,
          imageUrl: user.imageUrl,
        };
      } catch (err) {
        if (isNotFound(err)) return null; // deleted before this run started
        throw err;
      }
    });
    if (!profile) return { userId, skipped: "deleted in Clerk" };

    await step.run("upsert-user", async () => {
      // The first insert gets the default free credit; later syncs only refresh the profile.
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

    return { userId };
  },
);
