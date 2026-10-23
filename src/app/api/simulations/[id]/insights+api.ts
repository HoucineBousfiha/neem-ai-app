import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { error, noStore } from "@/lib/server/http";
import { simulationInsights } from "@/lib/server/simulations";

/**
 * Detailed timeline insights for one of the user's simulations, read from its plan (no model call).
 * Neem Plus (checked here, whatever the app shows): Neem Free gets 402 and the app opens the paywall.
 */
export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);

  const insights = await simulationInsights(userId, id);
  if (!insights) return error("not_found", 404);
  return Response.json(insights, { headers: noStore });
}
