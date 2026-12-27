import { getAppConfig } from "@/lib/server/app-config";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { noStore } from "@/lib/server/http";
import { freeAllowance, plusAllowance } from "@/lib/server/simulations";

/**
 * How many simulations are left (the day's free one, or Neem Plus's for 24 hours) and when the next
 * one comes, for Simulate, the product step and the profile. Enforced when
 * a simulation starts, not here: this only shows it. `paused`: new simulations or product readings
 * are switched off for now (app_config), so the Scan tab says so before a photo is sent.
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const [allowance, config] = await Promise.all([hasPlus(userId).then((plus) => (plus ? plusAllowance(userId) : freeAllowance(userId))), getAppConfig()]);
  return Response.json({ allowance, paused: config.simulationsPaused || config.readingsPaused }, { headers: noStore });
}
