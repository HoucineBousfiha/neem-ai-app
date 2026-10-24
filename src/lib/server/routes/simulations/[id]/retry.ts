import { inngest, simulationRequested } from "@/inngest/client";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { getSimulation, parseWidths, retrySimulation } from "@/lib/server/simulations";

/**
 * "Try again" after a failure: queues only the frames that are missing; finished ones are kept.
 * A second tap while it runs gets 409 instead of another paid run.
 */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const result = await retrySimulation(userId, id);
  if ("error" in result) {
    const status = { not_found: 404, attempt_limit: 422, daily_limit: 429, ai_paused: 503, not_failed: 409, simulation_in_progress: 409 }[result.error];
    return error(result.error, status, result.nextAt ? { nextAt: result.nextAt } : undefined);
  }

  const run = `retry-${result.simulation.updatedAt.getTime()}`;
  await inngest.send(
    simulationRequested.create({ userId, simulationId: result.simulation.id, run }, { id: `simulation-${result.simulation.id}-${run}` }),
  );
  const dto = await getSimulation(userId, result.simulation.id, parseWidths(new URL(request.url).searchParams));
  return Response.json(dto, { status: 202, headers: noStore });
}
