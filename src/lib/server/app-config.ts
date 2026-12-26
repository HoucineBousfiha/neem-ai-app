// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Settings that change without a deploy (the `app_config` table): pause the paid AI features when
// costs spike, a provider is down or a prompt misbehaves, and tune the daily limits. Read through a
// short cache, so a change reaches every request within CACHE_MS.
//
// The day's AI budget is applied here too: simulations are paused while today's cost (ai-costs.ts)
// is over it. Nothing is switched on or off, so a new day or a higher budget opens them by itself.
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { aiCosts, appConfig } from "@/db/schema";
import { appConfigFrom, DEFAULT_APP_CONFIG, type LiveConfig, withBudget } from "@/lib/server/app-config-values";

const CACHE_MS = 30_000;

// One cache per process: each API bundle has its own copy of this module (see expo-api-bundles).
const shared = globalThis as typeof globalThis & { __neemAppConfig?: { config: LiveConfig; at: number; loading?: Promise<LiveConfig> } };

const DEFAULTS = withBudget(DEFAULT_APP_CONFIG, 0);

/** Today in Morocco, as the database counts the day's AI cost. */
export const aiDay = sql`(now() at time zone 'Africa/Casablanca')::date`;

async function load(): Promise<LiveConfig> {
  const { rows } = await db.execute<{ settings: { key: string; value: unknown }[]; spent: number }>(sql`
    select
      (select coalesce(json_agg(json_build_object('key', ${appConfig.key}, 'value', ${appConfig.value})), '[]'::json) from ${appConfig}) as settings,
      (select coalesce(sum(${aiCosts.costMicros}), 0)::float8 / 1e6 from ${aiCosts} where ${aiCosts.day} = ${aiDay}) as spent`);
  const { config: stored, ignored } = appConfigFrom(rows[0].settings);
  if (ignored.length > 0) console.warn("app_config: ignored invalid or unknown keys:", ignored.join(", "));
  const config = withBudget(stored, rows[0].spent);
  shared.__neemAppConfig = { config, at: Date.now() };
  return config;
}

/** Makes the next request read the settings again (the budget was just reached). */
export function refreshAppConfig() {
  if (shared.__neemAppConfig) shared.__neemAppConfig.at = 0;
}

/**
 * The current settings. When the table can't be read, the last known settings stand (or the
 * defaults): a database hiccup never pauses or unpauses anything by itself.
 */
export async function getAppConfig(): Promise<LiveConfig> {
  const cached = shared.__neemAppConfig;
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.config;
  if (cached?.loading) return cached.loading;
  const loading = load().catch((err) => {
    console.error("app_config could not be read; keeping the last settings:", err instanceof Error ? err.message : err);
    const config = cached?.config ?? DEFAULTS;
    // Try again on the next request after a short wait, not on every request.
    shared.__neemAppConfig = { config, at: Date.now() - CACHE_MS + 5_000 };
    return config;
  });
  shared.__neemAppConfig = { config: cached?.config ?? DEFAULTS, at: cached?.at ?? 0, loading };
  return loading;
}

/** Which paid AI feature a switch covers. */
export type PausableFeature = "simulations" | "readings" | "assistant";

/** True while that feature is switched off (`ai_paused` to the app). */
export async function isPaused(feature: PausableFeature) {
  const config = await getAppConfig();
  return feature === "simulations" ? config.simulationsPaused : feature === "readings" ? config.readingsPaused : config.assistantPaused;
}
