import { inngest, routineUpdateRequested } from "@/inngest/client";
import { isPlausibleToday, isUuid, parseRoutineConfig, validateRoutineConfig } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { findRoutine } from "@/lib/server/routines";

const STATUSES = ["active", "paused"] as const;

/**
 * Edits one of the user's routines: `config` (times of day, frequency, days, reminder) and/or
 * `status` (pause or resume from the user's today). Queued through Inngest save-routine; the app
 * polls GET /api/routines until the routine carries this `requestId`.
 */
export async function PATCH(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isUuid(body.requestId)) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const { requestId } = body;

  // Someone else's routine looks exactly like a missing one.
  const routine = await findRoutine(userId, id);
  if (!routine) return Response.json({ error: "not_found" }, { status: 404 });

  const config = body.config === undefined ? undefined : parseRoutineConfig(body.config);
  if (config === null) return Response.json({ error: "invalid_config" }, { status: 400 });
  if (config) {
    const errors = validateRoutineConfig(config, routine.label);
    if (errors.length > 0) return Response.json({ error: "invalid_config", details: errors }, { status: 422 });
  }

  let status: { status: (typeof STATUSES)[number]; on: string } | undefined;
  if (body.status !== undefined) {
    const input = body.status as Record<string, unknown> | null;
    const value = STATUSES.find((s) => s === input?.status);
    if (!value || !isPlausibleToday(input?.on)) return Response.json({ error: "invalid_status" }, { status: 400 });
    status = { status: value, on: input.on };
  }
  if (!config && !status) return Response.json({ error: "nothing_to_change" }, { status: 400 });

  await inngest.send(
    routineUpdateRequested.create({ userId, requestId, routineId: routine.id, config, status }, { id: `routine-update-${requestId}` }),
  );
  return Response.json({ status: "queued", requestId }, { status: 202 });
}
