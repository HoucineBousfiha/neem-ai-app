import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { saveSimulation } from "@/lib/server/simulations";

/** "Save to my history": keeps the completed simulation for History. Idempotent. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const result = await saveSimulation(userId, id);
  if ("error" in result) return error(result.error, result.error === "not_found" ? 404 : 409);
  return Response.json({ id: result.simulation.id, savedAt: result.simulation.savedAt?.toISOString() ?? null }, { headers: noStore });
}
