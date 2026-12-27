// Server-only. Dev mode comes from INNGEST_DEV=1 in .env, so no event or signing keys are needed.
import { eventType, Inngest, staticSchema } from "inngest";

// Sentry for every server bundle that loads this module (each API route is bundled on its own).
import "@/lib/server/sentry";

import type { DateKey, LabelDirections, RoutineConfig, RoutineStatus } from "@/lib/routine-schedule";
import type { OrderActor, OrderStatus, ReturnStatus } from "@/shared/marketplace";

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
 * Stops a user's running work (simulations, faces, routines, devices, sync) the moment their
 * account deletion starts, so nothing writes their data back while it is being deleted.
 */
export const cancelOnUserDeletion = [
  { event: userDeleteRequested, match: "data.userId" },
  { event: clerkUserDeleted, match: "data.userId" },
];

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
    // Optional: events queued before these fields existed don't carry them.
    eventAtMs?: number | null;
    /** TRIAL, INTRO, NORMAL, PROMOTIONAL or PREPAID. */
    periodType?: string | null;
    transactionId?: string | null;
    /** Price in the purchase currency: 0 for a trial, negative for a refund. */
    price?: number | null;
    currency?: string | null;
    /** cancel_reason (CANCELLATION) or expiration_reason (EXPIRATION). */
    endReason?: string | null;
    newProductId?: string | null;
    gracePeriodEndsAtMs?: number | null;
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

/** Product details a routine keeps, resolved and checked by the API route before the event is sent. */
export type RoutineProduct = {
  productId: string | null;
  /** The marketplace product, delivered to them (PLAN.md 7.15). */
  catalogProductId?: string | null;
  key: string;
  name: string;
  brand: string | null;
  category: string | null;
  imagePath: string | null;
};

/**
 * "Confirm routine": create the user's routine for a product, or update it when that product
 * already has one. `requestId` is the event id (duplicates are dropped) and is written to the row,
 * which the app polls for to confirm the save.
 */
export const routineCreateRequested = eventType("routine/create.requested", {
  schema: staticSchema<{
    userId: string;
    requestId: string;
    product: RoutineProduct;
    simulationId: string | null;
    config: RoutineConfig;
    /** The user's local day the routine starts. */
    startsOn: DateKey;
    /** The product's usage plan, saved with the routine (what "label" schedules). */
    usagePlan?: LabelDirections | null;
  }>(),
});

/** Edit a routine's configuration, or pause or resume it from `on` (the user's local day). */
export const routineUpdateRequested = eventType("routine/update.requested", {
  schema: staticSchema<{
    userId: string;
    requestId: string;
    routineId: string;
    config?: RoutineConfig;
    status?: { status: RoutineStatus; on: DateKey };
  }>(),
});

/**
 * The app has a Firebase Cloud Messaging token for this device (after sign-in, a token refresh, a
 * language change): save it with the device's language and time zone for routine reminders.
 */
export const pushDeviceRegisterRequested = eventType("push/device.register.requested", {
  schema: staticSchema<{
    userId: string;
    token: string;
    platform: "ios" | "android";
    locale: string;
    timeZone: string;
  }>(),
});

/** The user signed out on this device: stop sending it their reminders. */
export const pushDeviceUnregisterRequested = eventType("push/device.unregister.requested", {
  schema: staticSchema<{ userId: string; token: string }>(),
});

/**
 * Generate a simulation's missing frames: the first run after "Continue", or a retry after a
 * failure. The event id is `simulation-<id>-<run>`, so a resent request never starts a second run.
 */
/**
 * Show a skin profile on the face model: edit the face photo with the profile's concerns (for the
 * profile screen, and as the simulation's Day 0). `profileId` lets a superseded request be skipped.
 */
export const personalizedFaceRequested = eventType("personalized-face/requested", {
  /** `settle`: asked by a profile edit; wait a moment so quick successive edits pay only for the last. */
  schema: staticSchema<{ userId: string; faceId: string; profileId: string; settle?: boolean }>(),
});

/** A shop added a product (seller listing): the AI proposes whether it can be simulated. */
export const productProposalRequested = eventType("catalog/product.proposal.requested", {
  schema: staticSchema<{ productId: string }>(),
});

/** A checkout placed orders: tell each shop about its new one (seller orders). */
export const ordersPlaced = eventType("marketplace/orders.placed", {
  schema: staticSchema<{ numbers: string[] }>(),
});

/** An order moved (by the shop, the buyer or the system): tell whoever should hear about it (order jobs). */
export const orderMoved = eventType("marketplace/order.moved", {
  schema: staticSchema<{ number: string; status: OrderStatus; actor: OrderActor }>(),
});

/** A return moved (asked for, answered, disputed, decided, refunded): tell the buyer or the shop. */
export const returnMoved = eventType("marketplace/return.moved", {
  schema: staticSchema<{ number: string; status: ReturnStatus }>(),
});

/** Someone's shop has things waiting this morning (`day`, Morocco's): send them the daily email. */
export const dailyShopEmailDue = eventType("marketplace/daily-email.due", {
  schema: staticSchema<{ userId: string; day: string }>(),
});

/** A buyer or a shop wrote in a chat: tell the other side, unless they read it at once. */
export const messageSent = eventType("marketplace/chat.message", {
  schema: staticSchema<{ id: string }>(),
});

export const simulationRequested = eventType("simulation/requested", {
  schema: staticSchema<{ userId: string; simulationId: string; run: string }>(),
});

/** A simulation ended as stalled (recover-stalled-runs): cancels any run of it still alive. */
export const simulationStalled = eventType("simulation/stalled", {
  schema: staticSchema<{ simulationId: string }>(),
});
