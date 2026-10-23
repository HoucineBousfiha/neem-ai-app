// Server-only: import from API routes and Inngest functions, never from app screens.
//
// Settings that change without a deploy (the `app_config` table): pause the paid AI features when
// costs spike, a provider is down or a prompt misbehaves, and tune the daily limits. Read through a
// short cache, so a change reaches every request within CACHE_MS.
import { db } from "@/db";
import { appConfig } from "@/db/schema";
import { type AppConfig, appConfigFrom, DEFAULT_APP_CONFIG } from "@/lib/server/app-config-values";

const CACHE_MS = 30_000;

// One cache per process: each API bundle has its own copy of this module (see expo-api-bundles).
const shared = globalThis as typeof globalThis & { __neemAppConfig?: { config: AppConfig; at: number; loading?: Promise<AppConfig> } };

async function load(): Promise<AppConfig> {
  const rows = await db.select({ key: appConfig.key, value: appConfig.value }).from(appConfig);
  const { config, ignored } = appConfigFrom(rows);
  if (ignored.length > 0) console.warn("app_config: ignored invalid or unknown keys:", ignored.join(", "));
  shared.__neemAppConfig = { config, at: Date.now() };
  return config;
}

/**
 * The current settings. When the table can't be read, the last known settings stand (or the
 * defaults): a database hiccup never pauses or unpauses anything by itself.
 */
export async function getAppConfig(): Promise<AppConfig> {
  const cached = shared.__neemAppConfig;
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.config;
  if (cached?.loading) return cached.loading;
  const loading = load().catch((err) => {
    console.error("app_config could not be read; keeping the last settings:", err instanceof Error ? err.message : err);
    const config = cached?.config ?? DEFAULT_APP_CONFIG;
    // Try again on the next request after a short wait, not on every request.
    shared.__neemAppConfig = { config, at: Date.now() - CACHE_MS + 5_000 };
    return config;
  });
  shared.__neemAppConfig = { config: cached?.config ?? DEFAULT_APP_CONFIG, at: cached?.at ?? 0, loading };
  return loading;
}

/** Which paid AI feature a switch covers. */
export type PausableFeature = "simulations" | "readings" | "assistant";

/** True while that feature is switched off (`ai_paused` to the app). */
export async function isPaused(feature: PausableFeature) {
  const config = await getAppConfig();
  return feature === "simulations" ? config.simulationsPaused : feature === "readings" ? config.readingsPaused : config.assistantPaused;
}
