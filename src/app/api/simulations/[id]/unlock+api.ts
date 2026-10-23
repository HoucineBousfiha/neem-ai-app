import { inngest, simulationRequested } from "@/inngest/client";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { getSimulation, parseWidths, unlockSimulation } from "@/lib/server/simulations";

const STATUS = { not_found: 404, plus_required: 402, not_finished: 409, simulation_in_progress: 409, ai_paused: 503 } as const;

/**
 * Neem Plus unlocks the free simulation's full timeline: queues its locked days (Day 30 and 60)
 * and returns at once; the app polls GET /api/simulations/<id>. Repeating it is harmless.
 */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const result = await unlockSimulation(userId, id);
  if ("error" in result) return error(result.error, STATUS[result.error]);

  if (result.queued) {
    const run = `unlock-${result.simulation.updatedAt.getTime()}`;
    await inngest.send(
      simulationRequested.create({ userId, simulationId: result.simulation.id, run }, { id: `simulation-${result.simulation.id}-${run}` }),
    );
  }
  const dto = await getSimulation(userId, result.simulation.id, parseWidths(new URL(request.url).searchParams));
  return Response.json(dto, { status: result.queued ? 202 : 200, headers: noStore });
}
