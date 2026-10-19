import { inArray } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { purchasePeriod, refreshEntitlement } from "@/lib/server/entitlements";
import { revenueCatConfigured } from "@/lib/server/revenuecat";
import { reportServerError, serverLog } from "@/lib/server/sentry";

import { billingSyncRequested, inngest, revenueCatEventReceived } from "../client";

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
    }
    return { type, results };
  },
);
