import { getAppConfig } from "@/lib/server/app-config";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { noStore } from "@/lib/server/http";
import { plusAllowance } from "@/lib/server/simulations";

/**
 * Neem Plus's simulations for the next 24 hours (used, left, when the next one frees up), for the
 * menu and profile. `allowance: null` without Plus (its simulation is the free one). Enforced when
 * a simulation starts, not here: this only shows it. `paused`: new simulations or product readings
 * are switched off for now (app_config), so the Scan tab says so before a photo is sent.
 */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const [allowance, config] = await Promise.all([(async () => ((await hasPlus(userId)) ? await plusAllowance(userId) : null))(), getAppConfig()]);
  return Response.json({ allowance, paused: config.simulationsPaused || config.readingsPaused }, { headers: noStore });
}
