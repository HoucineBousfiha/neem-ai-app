import { eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { entitlements, reminderDeliveries, routineCompletions, routines, users } from "@/db/schema";
import { clerk, isNotFound } from "@/lib/server/clerk";
import { deleteUserDevices } from "@/lib/server/reminders";
import { deleteSimulationData } from "@/lib/server/simulations";
import { deleteRevenueCatCustomer, revenueCatConfigured } from "@/lib/server/revenuecat";

import { clerkUserDeleted, inngest, userDeleteRequested } from "../client";

/**
 * Deletes the user's row and everything that refers to it: routines with their check-ins and
 * reminder log, and the Neem Plus mirror. Only `free_credit_claims` stays (a hash of the email, no
 * personal data), so a new account with the same email doesn't earn a second free credit.
 */
async function deleteUserRows(userId: string) {
  const owned = db.select({ id: routines.id }).from(routines).where(eq(routines.userId, userId));
  await db.delete(reminderDeliveries).where(inArray(reminderDeliveries.routineId, owned));
  await db.delete(routineCompletions).where(eq(routineCompletions.userId, userId));
  await db.delete(routines).where(eq(routines.userId, userId));
  await db.delete(entitlements).where(eq(entitlements.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
}

export const deleteUser = inngest.createFunction(
  {
    id: "delete-user",
    triggers: [userDeleteRequested, clerkUserDeleted],
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId } = event.data;

    // Clerk first: it signs the user out everywhere, so no request still on its way (the app's
    // account sync recreates a missing row) can write the user back after the rows below are
    // gone. When Clerk itself reported the deletion there is nothing left to delete there.
    if (event.name === userDeleteRequested.name) {
      await step.run("delete-in-clerk", async () => {
        try {
          await clerk.users.deleteUser(userId); // also revokes every session
        } catch (err) {
          if (!isNotFound(err)) throw err; // already gone: retries are safe
        }
      });
    }

    // No more reminders to the user's phones.
    await step.run("delete-push-devices", () => deleteUserDevices(userId));

    // Skin profiles, product scans, simulations, and their photos and generated frames in ImageKit.
    await step.run("delete-simulation-data", () => deleteSimulationData(userId));

    // RevenueCat keeps purchase history per customer; delete it too (GDPR). A store subscription
    // itself stays with the store account and is cancelled there.
    if (revenueCatConfigured) {
      await step.run("delete-in-revenuecat", () => deleteRevenueCatCustomer(userId)); // 404 counts as done
    }

    // Last, once nothing else refers to it: the user's row itself.
    await step.run("delete-in-neon", () => deleteUserRows(userId));

    return { userId };
  },
);
