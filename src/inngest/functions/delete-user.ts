import { deleteUserImages, deleteUserRows } from "@/lib/server/account-deletion";
import { clerk, isNotFound } from "@/lib/server/clerk";
import { deleteRevenueCatCustomer, revenueCatConfigured } from "@/lib/server/revenuecat";

import { clerkUserDeleted, inngest, userDeleteRequested } from "../client";

/**
 * Long enough for an image step that was already running when the deletion began (an edit takes
 * at most 180 s) to finish, so nothing lands in the user's ImageKit folder after it is deleted.
 */
const RUNNING_STEPS_GRACE = "4m";

/**
 * "Delete account": removes the user from Clerk, Neon, RevenueCat and ImageKit. Every step is safe
 * to repeat and retried on its own, so a failing service (ImageKit, RevenueCat) never keeps the
 * user's data in Neon: the database goes in one transaction, right after Clerk. The user's other
 * work (simulations, faces, routines, sync) is cancelled as soon as this starts (cancelOnUserDeletion).
 */
export const deleteUser = inngest.createFunction(
  {
    id: "delete-user",
    triggers: [userDeleteRequested, clerkUserDeleted],
    // The app's request and Clerk's own user.deleted both arrive: one run at a time per user.
    concurrency: { key: "event.data.userId", limit: 1 },
    retries: 10,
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

    // Everything the user owns in Neon, the user's row included, in one transaction. Only the
    // free credit claim (an email hash) stays, so the same email never earns a second credit.
    await step.run("delete-in-neon", () => deleteUserRows(userId));

    // RevenueCat keeps purchase history per customer; delete it too (GDPR). A store subscription
    // itself stays with the store account and is cancelled there.
    if (revenueCatConfigured) {
      await step.run("delete-in-revenuecat", () => deleteRevenueCatCustomer(userId)); // 404 counts as done
    }

    // Last, the photos and generated images, once no running step can add one.
    await step.sleep("let-running-steps-finish", RUNNING_STEPS_GRACE);
    await step.run("delete-images", () => deleteUserImages(userId));

    return { userId };
  },
);
