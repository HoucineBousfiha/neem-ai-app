// Server-only. Dev mode comes from INNGEST_DEV=1 in .env, so no event or signing keys are needed.
import { eventType, Inngest, staticSchema } from "inngest";

export const inngest = new Inngest({ id: "neem-ai-app" });

/**
 * Copy the user's current Clerk profile into Neon. Sent by the Clerk webhook (user.created /
 * user.updated) and by the app after each sign-in, so local dev works without a webhook tunnel.
 */
export const userSyncRequested = eventType("user/sync.requested", {
  schema: staticSchema<{ userId: string; locale?: string }>(),
});

/** The user tapped "Delete account" in the app: delete them from Neon and Clerk. */
export const userDeleteRequested = eventType("user/delete.requested", {
  schema: staticSchema<{ userId: string }>(),
});

/** Clerk deleted the user (from the app flow above, or from the Clerk Dashboard). */
export const clerkUserDeleted = eventType("clerk/user.deleted", {
  schema: staticSchema<{ userId: string }>(),
});
