import { inngest, simulationRequested } from "@/inngest/client";
import { isUuid } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, localeOf, noStore } from "@/lib/server/http";
import { createSimulation, getSimulation, listSimulations, parseWidths } from "@/lib/server/simulations";

const STATUS: Record<string, number> = {
  simulation_in_progress: 409,
  account_not_ready: 409,
  daily_limit: 429,
  ai_paused: 503,
};

/** `?which=saved`: History. `?which=open`: the latest unsaved simulation, to resume after a relaunch. */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const params = new URL(request.url).searchParams;
  const which = params.get("which") === "open" ? "open" : "saved";
  const simulations = await listSimulations(userId, which, parseWidths(params));
  return Response.json({ simulations }, { headers: noStore });
}

/**
 * "Continue" on the relevance screen: records the simulation, then queues its generation (Inngest
 * run-simulation) and returns at once; the app polls GET /api/simulations/<id>. Resending the same
 * `requestId` returns the same simulation and never queues a second run. With `answers` (how much of
 * each thing the product is for: PLAN.md 7.15) no skin profile is needed.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = await jsonBody(request);
  if (!body || !isUuid(body.requestId)) return error("invalid_request", 400);

  const result = await createSimulation(userId, {
    requestId: body.requestId,
    skinProfileId: body.skinProfileId,
    productScanId: body.productScanId,
    answers: body.answers,
    locale: localeOf(body.locale),
  });
  if ("error" in result) {
    // The daily limit says when the next simulation frees up; in progress, which one it is.
    const extra = result.simulationId ? { simulationId: result.simulationId } : result.nextAt ? { nextAt: result.nextAt } : undefined;
    return error(result.error, STATUS[result.error] ?? 422, extra);
  }

  const { simulation } = result;
  // Sent again for a repeated request too: if the first send was lost, this one starts the run;
  // otherwise Inngest drops it as a duplicate of the same event id.
  if (simulation.status === "queued") {
    await inngest.send(
      simulationRequested.create(
        { userId, simulationId: simulation.id, run: "initial" },
        { id: `simulation-${simulation.id}-initial` },
      ),
    );
  }

  const dto = await getSimulation(userId, simulation.id, parseWidths(new URL(request.url).searchParams));
  return Response.json(dto, { status: result.created ? 202 : 200, headers: noStore });
}
