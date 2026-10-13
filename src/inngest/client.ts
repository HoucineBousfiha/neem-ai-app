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

/**
 * A RevenueCat webhook delivery (purchase, renewal, cancellation, expiration, transfer…). The
 * function re-reads each user's status from RevenueCat rather than trusting the event's order.
 */
export const revenueCatEventReceived = eventType("revenuecat/event.received", {
  schema: staticSchema<{
    type: string;
    /** Every app user id the event names: the user, their aliases and both sides of a transfer. */
    appUserIds: string[];
    productId: string | null;
    store: string | null;
    environment: string | null;
    purchasedAtMs: number | null;
    expirationAtMs: number | null;
  }>(),
});

/**
 * The app finished a purchase or restore, or the store says Plus while the account doesn't: re-read
 * the user's entitlement from RevenueCat. Same function as the webhook, so the two never race.
 * `appUserIds` holds just the signed-in user; it shares the webhook event's concurrency key.
 */
export const billingSyncRequested = eventType("billing/sync.requested", {
  schema: staticSchema<{ appUserIds: [string]; reason: "purchase" | "restore" | "heal" }>(),
});
