import { NonRetriableError } from "inngest";

import { validateRoutineConfig } from "@/lib/routine-schedule";
import { deliveredProduct } from "@/lib/server/routine-products";
import { findRoutine, updateRoutine, upsertRoutine } from "@/lib/server/routines";

import { cancelOnUserDeletion, inngest, routineCreateRequested, routineUpdateRequested } from "../client";

/**
 * Writes a routine for "Confirm routine" and for every later edit (times of day, frequency, custom
 * days, reminder, pause and resume). The API route already checked the request; the product and
 * the routine are checked again here against the database, in case they changed since.
 */
export const saveRoutine = inngest.createFunction(
  {
    id: "save-routine",
    triggers: [routineCreateRequested, routineUpdateRequested],
    cancelOn: cancelOnUserDeletion,
    // One write per user at a time, in the order the app sent them.
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    // "Confirm routine" (routine/create.requested).
    if ("product" in event.data) {
      const data = event.data;
      // Still delivered: a return between the tap and the save takes it out.
      await step.run("check-product", async () => {
        if (!(await deliveredProduct(data.userId, data.product))) throw new NonRetriableError("Not a product delivered to them");
      });
      const errors = validateRoutineConfig(data.config);
      if (errors.length > 0) throw new NonRetriableError(`Invalid routine: ${errors.join(", ")}`);

      const routineId = await step.run("upsert-routine", () => upsertRoutine(data));
      return { routineId, requestId: data.requestId };
    }

    // An edit (routine/update.requested).
    const data = event.data;
    if (data.config) {
      const config = data.config;
      const routine = await step.run("read-routine", () => findRoutine(data.userId, data.routineId));
      if (!routine) throw new NonRetriableError("Routine not found for this user");
      const errors = validateRoutineConfig(config);
      if (errors.length > 0) throw new NonRetriableError(`Invalid routine: ${errors.join(", ")}`);
    }

    const updated = await step.run("update-routine", () => updateRoutine(data));
    if (!updated) throw new NonRetriableError("Routine not found for this user");
    return { routineId: data.routineId, requestId: data.requestId };
  },
);
