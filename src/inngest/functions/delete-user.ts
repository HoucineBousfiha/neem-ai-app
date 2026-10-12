import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { clerk, isNotFound } from "@/lib/server/clerk";

import { clerkUserDeleted, inngest, userDeleteRequested } from "../client";

export const deleteUser = inngest.createFunction(
  {
    id: "delete-user",
    triggers: [userDeleteRequested, clerkUserDeleted],
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId } = event.data;

    await step.run("soft-delete-in-neon", async () => {
      // Keep the row (and its id) for billing and simulation history; drop the personal data.
      await db
        .update(users)
        .set({ email: null, firstName: null, lastName: null, imageUrl: null, deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(users.id, userId));
    });

    // When Clerk itself reported the deletion there is nothing left to delete there.
    if (event.name === userDeleteRequested.name) {
      await step.run("delete-in-clerk", async () => {
        try {
          await clerk.users.deleteUser(userId); // also revokes every session
        } catch (err) {
          if (!isNotFound(err)) throw err; // already gone: retries are safe
        }
      });
    }

    return { userId };
  },
);
