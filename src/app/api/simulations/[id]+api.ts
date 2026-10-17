import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { getSimulation, parseWidths } from "@/lib/server/simulations";

/**
 * One of the user's simulations: status, frames (signed URLs for the requested widths `w` and `t`),
 * profile, product and summaries. The app polls it while frames are generated. Someone else's
 * simulation looks exactly like a missing one.
 */
export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const simulation = await getSimulation(userId, id, parseWidths(new URL(request.url).searchParams));
  if (!simulation) return error("not_found", 404);
  return Response.json(simulation, { headers: noStore });
}
