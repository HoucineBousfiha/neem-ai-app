import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { inngest, routineCreateRequested } from "@/inngest/client";
import {
  addDays,
  isDateKey,
  isPlausibleToday,
  isUuid,
  type LabelDirections,
  parseRoutineConfig,
  validateRoutineConfig,
} from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { findSavableSimulation, simulationUsagePlan } from "@/lib/server/simulations";
import { listCompletions, listRoutines, resolveProduct, type RoutinesResponse } from "@/lib/server/routines";

// My Schedule asks for a week or two at a time.
const MAX_RANGE_DAYS = 62;

/**
 * The user's routines, and their completed tasks from `from` to `to` (local days, inclusive).
 * `pw` asks for the product photos at a smaller width (the widgets' thumbnails).
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const params = new URL(request.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  if (!isDateKey(from) || !isDateKey(to) || to < from || addDays(from, MAX_RANGE_DAYS) < to) {
    return Response.json({ error: "invalid_range" }, { status: 400 });
  }

  const photoWidth = Number(params.get("pw"));
  const [routines, completions] = await Promise.all([
    listRoutines(userId, Number.isFinite(photoWidth) && photoWidth > 0 ? photoWidth : undefined),
    listCompletions(userId, from, to),
  ]);
  const body: RoutinesResponse = { routines, completions };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

/**
 * "Confirm routine": checks the request, then queues the save (Inngest save-routine). The app polls
 * GET until a routine carries this `requestId`. Resending the same request is harmless.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isUuid(body.requestId)) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const { requestId } = body;

  const config = parseRoutineConfig(body.config);
  if (!config) return Response.json({ error: "invalid_config" }, { status: 400 });
  if (!isPlausibleToday(body.startsOn)) return Response.json({ error: "invalid_start" }, { status: 400 });
  // The routine may come from one of the user's own finished simulations; never a made-up one.
  let simulationId: string | null = null;
  let usagePlan: LabelDirections | null = null;
  if (body.simulationId != null) {
    const simulation = await findSavableSimulation(userId, body.simulationId);
    if (!simulation) return Response.json({ error: "unknown_simulation" }, { status: 422 });
    simulationId = simulation.id;
    usagePlan = await simulationUsagePlan(simulation);
  }

  const resolved = await resolveProduct(userId, body.product);
  if ("error" in resolved) return Response.json({ error: resolved.error }, { status: 422 });
  // The plan "Follow product recommendations" schedules: the product analysis's, else the catalog's.
  usagePlan ??= resolved.label;

  const errors = validateRoutineConfig(config);
  if (errors.length > 0) return Response.json({ error: "invalid_config", details: errors }, { status: 422 });

  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  if (!user) return Response.json({ error: "account_not_ready" }, { status: 409 });

  await inngest.send(
    routineCreateRequested.create(
      { userId, requestId, product: resolved.product, simulationId, config, startsOn: body.startsOn, usagePlan },
      { id: `routine-create-${requestId}` },
    ),
  );
  return Response.json({ status: "queued", requestId }, { status: 202 });
}
