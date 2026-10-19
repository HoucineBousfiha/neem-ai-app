import { decideFreeCredit } from "@/lib/server/free-credit";
import { readClerkUser, upsertUser } from "@/lib/server/user-sync";

import { cancelOnUserDeletion, inngest, userSyncRequested } from "../client";

/**
 * Clerk → Neon in the background: from the Clerk webhook, and as the fallback when the app's
 * sign-in sync (POST /api/me, which does the same inline) couldn't run.
 */
export const syncClerkUser = inngest.createFunction(
  {
    id: "sync-clerk-user",
    triggers: [userSyncRequested],
    cancelOn: cancelOnUserDeletion,
    // Sign-in and the webhook often fire together; one run per user at a time keeps writes ordered.
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId, locale } = event.data;

    // Read Clerk at run time rather than trusting the event payload: retries and
    // out-of-order webhooks then always write the latest profile.
    const clerkUser = await step.run("fetch-clerk-user", () => readClerkUser(userId));
    if (!clerkUser) return { userId, skipped: "deleted in Clerk" };
    const { profile, verifiedEmailHashes } = clerkUser;

    await step.run("upsert-user", () => upsertUser(userId, profile, locale));

    // Runs on every sync but only acts while the account is still pending.
    const freeCredit = await step.run("decide-free-credit", () => decideFreeCredit(userId, verifiedEmailHashes));

    return { userId, freeCredit };
  },
);
