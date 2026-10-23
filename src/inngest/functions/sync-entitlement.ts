import { desc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { pushDevices, users } from "@/db/schema";
import { billingEmail, billingEmailKind, type BillingEmailInput, type BillingEmailKind } from "@/lib/server/billing-email";
import { purchasePeriod, refreshEntitlement } from "@/lib/server/entitlements";
import { BILLING_EVENTS, trackEvent } from "@/lib/server/events";
import { emailConfigured, ResendError, sendEmail } from "@/lib/server/resend";
import { revenueCatConfigured } from "@/lib/server/revenuecat";
import { reportServerError, serverLog } from "@/lib/server/sentry";

import { billingSyncRequested, inngest, revenueCatEventReceived } from "../client";

type EmailDetails = Omit<BillingEmailInput, "kind" | "locale" | "firstName" | "timeZone">;

/**
 * Emails the user about a Neem Plus event, in their app language. Best effort: a permanent failure
 * (no address, rejected by Resend) is reported and skipped; a transient one throws so Inngest retries.
 */
async function sendBillingEmail(userId: string, kind: BillingEmailKind, details: EmailDetails, key: string) {
  const [user] = await db
    .select({ email: users.email, firstName: users.firstName, locale: users.locale })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.email) return { skipped: "no email" };
  // The latest device's time zone, so dates fall on the user's own calendar day.
  const [device] = await db
    .select({ timeZone: pushDevices.timeZone })
    .from(pushDevices)
    .where(eq(pushDevices.userId, userId))
    .orderBy(desc(pushDevices.updatedAt))
    .limit(1);

  const email = billingEmail({ ...details, kind, locale: user.locale, firstName: user.firstName, timeZone: device?.timeZone ?? null });
  try {
    const id = await sendEmail({ to: user.email, ...email, tags: { category: "billing", kind } }, key);
    return { sent: id };
  } catch (err) {
    const transient = !(err instanceof ResendError) || err.status === 429 || err.status >= 500;
    await reportServerError(err, { area: "billing", userId, extra: { kind, transient } });
    if (transient) throw err;
    return { skipped: "rejected" };
  }
}

/**
 * Mirrors Neem Plus into Neon for every user a RevenueCat webhook event names, and for the app's own
 * requests after a purchase or restore. RevenueCat's REST API decides; neither payload is trusted.
 */
export const syncEntitlement = inngest.createFunction(
  {
    id: "sync-entitlement",
    triggers: [revenueCatEventReceived, billingSyncRequested],
    // One refresh at a time per customer, so an older read never lands after a newer one.
    concurrency: { key: "event.data.appUserIds[0]", limit: 1 },
  },
  async ({ event, step, logger }) => {
    // The app's request (billing/sync.requested): only the signed-in user, no purchase details.
    if ("reason" in event.data) {
      const [userId] = event.data.appUserIds;
      const { reason } = event.data;
      if (!revenueCatConfigured) {
        logger.warn("Billing sync requested but REVENUECAT_SECRET_API_KEY / REVENUECAT_PROJECT_ID are not set");
        return { skipped: "not configured" };
      }
      const isPro = await step.run("refresh", async () => {
        try {
          return (await refreshEntitlement(userId))?.isPro ?? null;
        } catch (err) {
          await reportServerError(err, { area: "billing", userId, extra: { reason } });
          throw err;
        }
      });
      // Billing trail in Sentry Logs: each purchase, restore and repair, and what RevenueCat said.
      serverLog("info", "Plus refreshed after an app request", { area: "billing", userId, reason, isPro: isPro ?? undefined });
      return { reason: event.data.reason, results: { [userId]: isPro } };
    }

    const { type, appUserIds, productId, store, environment, purchasedAtMs, expirationAtMs } = event.data;
    const emailKind = billingEmailKind(type, event.data.endReason);

    // The dashboard's "Send test event" carries a made-up customer.
    if (type === "TEST") return { skipped: "test event" };
    if (!revenueCatConfigured) {
      logger.warn("RevenueCat webhook received but REVENUECAT_SECRET_API_KEY / REVENUECAT_PROJECT_ID are not set");
      return { skipped: "not configured" };
    }

    // Anonymous RevenueCat ids and users from other environments aren't in this database.
    const userIds = await step.run("find-users", async () => {
      const rows = await db.select({ id: users.id }).from(users).where(inArray(users.id, appUserIds));
      return rows.map((row) => row.id);
    });

    // A transfer moves the subscription away from some users: they get no purchase details.
    const details =
      type === "TRANSFER"
        ? {}
        : { productId, period: purchasePeriod(productId, purchasedAtMs, expirationAtMs), store, environment };

    const results: Record<string, boolean | null> = {};
    for (const userId of userIds) {
      results[userId] = await step.run(`refresh-${userId}`, async () => {
        try {
          const status = await refreshEntitlement(userId, details);
          return status?.isPro ?? null;
        } catch (err) {
          await reportServerError(err, { area: "billing", userId, extra: { type, productId, store, environment } });
          throw err;
        }
      });
      serverLog("info", `RevenueCat ${type}`, { area: "billing", userId, type, productId, store, environment, isPro: results[userId] ?? undefined });
      const funnel = BILLING_EVENTS[type];
      if (funnel) {
        await step.run(`event-${userId}`, () => trackEvent(userId, funnel, { productId, store, environment }, `${event.id}:${userId}`));
      }
      if (emailKind && emailConfigured) {
        // A plan change names the old product in product_id and the new one in new_product_id.
        const emailProduct = type === "PRODUCT_CHANGE" ? (event.data.newProductId ?? productId) : productId;
        const details: EmailDetails = {
          period: purchasePeriod(emailProduct, purchasedAtMs, expirationAtMs),
          store,
          environment,
          transactionId: event.data.transactionId ?? null,
          price: event.data.price ?? null,
          currency: event.data.currency ?? null,
          purchasedAtMs,
          expirationAtMs,
          eventAtMs: event.data.eventAtMs ?? null,
          gracePeriodEndsAtMs: event.data.gracePeriodEndsAtMs ?? null,
        };
        await step.run(`email-${userId}`, () => sendBillingEmail(userId, emailKind, details, `billing-email:${event.id}:${userId}`));
      }
    }
    return { type, results };
  },
);
