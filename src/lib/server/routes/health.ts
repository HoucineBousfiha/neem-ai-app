import { sql } from "drizzle-orm";

import { db } from "@/db";
import { getAppConfig } from "@/lib/server/app-config";
import { noStore } from "@/lib/server/http";

// Longer than this and the server counts as down for users too.
const CHECK_MS = 5000;

const within = <T,>(promise: Promise<T>) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out")), CHECK_MS))]);

/**
 * For an uptime monitor (public, no sign-in, no user data): 200 when the server answers and the
 * database does too, else 503, so an outage alerts before users notice. Also says whether any AI
 * feature is paused in app_config, so a pause left on by mistake shows up.
 */
export async function GET() {
  const started = Date.now();
  try {
    await within(db.execute(sql`select 1`));
    const config = await within(getAppConfig());
    const paused = [
      config.simulationsPaused && "simulations",
      config.readingsPaused && "readings",
      config.assistantPaused && "assistant",
    ].filter((name) => name !== false);
    // "budget": the day's AI budget is used up, so simulations open again at midnight in Morocco.
    if (config.overDailyBudget) paused.push("budget");
    return Response.json({ ok: true, database: "ok", paused, ms: Date.now() - started }, { headers: noStore });
  } catch (err) {
    console.error("Health check failed:", err instanceof Error ? err.message : err);
    return Response.json({ ok: false, database: "unreachable", ms: Date.now() - started }, { status: 503, headers: noStore });
  }
}
