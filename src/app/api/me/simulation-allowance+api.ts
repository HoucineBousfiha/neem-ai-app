import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { noStore } from "@/lib/server/http";
import { plusAllowance } from "@/lib/server/simulations";

/**
 * Neem Plus's simulations for the next 24 hours (used, left, when the next one frees up), for the
 * menu and profile. `allowance: null` without Plus (its simulation is the free one). Enforced when
 * a simulation starts, not here: this only shows it.
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const allowance = (await hasPlus(userId)) ? await plusAllowance(userId) : null;
  return Response.json({ allowance }, { headers: noStore });
}
