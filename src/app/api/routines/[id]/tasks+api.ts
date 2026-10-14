import { inngest, routineTaskRequested } from "@/inngest/client";
import { canCompleteTask, parseTaskRequest } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { findRoutine } from "@/lib/server/routines";

/**
 * Ticks (or unticks) one task of the user's routine: `date` (local day), `slot` and `completed`.
 * Queued through Inngest set-routine-task; the app polls GET /api/routines for the result.
 */
export async function PUT(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const task = parseTaskRequest(await request.json().catch(() => null));
  if (!task) return Response.json({ error: "invalid_request" }, { status: 400 });
  const { requestId, date, slot, completed } = task;

  // Someone else's routine looks exactly like a missing one.
  const routine = await findRoutine(userId, id);
  if (!routine) return Response.json({ error: "not_found" }, { status: 404 });
  if (completed && !canCompleteTask(routine, date, slot)) return Response.json({ error: "not_due" }, { status: 422 });

  await inngest.send(
    routineTaskRequested.create(
      { userId, requestId, routineId: routine.id, date, slot, completed },
      { id: `routine-task-${requestId}` },
    ),
  );
  return Response.json({ status: "queued", requestId }, { status: 202 });
}
