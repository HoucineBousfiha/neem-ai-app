import { NonRetriableError } from "inngest";

import { canCompleteTask } from "@/lib/routine-schedule";
import { findRoutine, setTaskCompleted } from "@/lib/server/routines";

import { inngest, routineTaskRequested } from "../client";

/** Marks a routine task done (or not done) on My Schedule. Repeated requests leave one record. */
export const setRoutineTask = inngest.createFunction(
  {
    id: "set-routine-task",
    triggers: [routineTaskRequested],
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId, routineId, date, slot, completed } = event.data;

    const routine = await step.run("read-routine", () => findRoutine(userId, routineId));
    if (!routine) throw new NonRetriableError("Routine not found for this user");
    // Only due tasks can be ticked; clearing one is always allowed, so history can be corrected.
    if (completed && !canCompleteTask(routine, date, slot)) throw new NonRetriableError("Task is not due on this day");

    await step.run("write-completion", () => setTaskCompleted({ userId, routineId, date, slot, completed }));
    return { routineId, date, slot, completed };
  },
);
