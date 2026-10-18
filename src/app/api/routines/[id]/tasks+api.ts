import { canCompleteTask, parseTaskRequest } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { noStore } from "@/lib/server/http";
import { findRoutine, setTaskCompleted } from "@/lib/server/routines";

/**
 * Ticks (or unticks) one task of the user's routine: `date` (local day), `slot` and `completed`.
 * Written straight away (one small idempotent write, nothing to queue), so the answer is the
 * result: the app has already shown the tick and only needs to know it held.
 */
export async function PUT(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const task = parseTaskRequest(await request.json().catch(() => null));
  if (!task) return Response.json({ error: "invalid_request" }, { status: 400 });
  const { date, slot, completed } = task;

  // Someone else's routine looks exactly like a missing one.
  const routine = await findRoutine(userId, id);
  if (!routine) return Response.json({ error: "not_found" }, { status: 404 });
  // Only due tasks can be ticked; clearing one is always allowed, so history can be corrected.
  if (completed && !canCompleteTask(routine, date, slot)) return Response.json({ error: "not_due" }, { status: 422 });

  // Repeats leave one record (ticking) or none (unticking).
  await setTaskCompleted({ userId, routineId: routine.id, date, slot, completed });
  return Response.json({ routineId: routine.id, date, slot, completed }, { headers: noStore });
}
