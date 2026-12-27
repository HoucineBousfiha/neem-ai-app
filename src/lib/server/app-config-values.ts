// The settings in `app_config` (see app-config.ts): their defaults and how a stored value is read.
// Pure: no database, so it is unit-tested and shared with the `npm run config` script.

export type ReadLimits = { product: { free: number; plus: number }; skin: { free: number; plus: number } };

export type AppConfig = {
  /** No new simulation, retry or unlock (the app and the assistant say so); runs already going finish. */
  simulationsPaused: boolean;
  /** No product or skin readings. */
  readingsPaused: boolean;
  /** The Neem Assistant answers no new message. */
  assistantPaused: boolean;
  /** Neem Plus's new simulations per rolling 24 hours. The paywall, website and Terms say 5. */
  plusDailySimulations: number;
  /** Every account's free simulations per day (Morocco's day). The app and the website say one. */
  freeDailySimulations: number;
  /** Product and skin readings per rolling 24 hours (usage-limits.ts). */
  readLimits: ReadLimits;
  /** Personalized Day 0 faces made per user per rolling 24 hours; 0 pauses them. */
  dayZeroDailyCap: number;
  /** Messages a member can send the Neem Assistant per rolling 24 hours. */
  assistantDailyMessages: number;
  /**
   * What the AI may cost in a day (Morocco's day), in whole US dollars. Once reached, new
   * simulations are paused until midnight, or until this is raised; 0 pauses them all the time.
   */
  dailyAiBudget: number;
};

/** The settings in effect now: `simulationsPaused` is also true while the day's budget is used up. */
export type LiveConfig = AppConfig & { overDailyBudget: boolean };

/** What runs when nothing is stored: the values the app shipped with. */
export const DEFAULT_APP_CONFIG: AppConfig = {
  simulationsPaused: false,
  readingsPaused: false,
  assistantPaused: false,
  plusDailySimulations: 5,
  freeDailySimulations: 1,
  // Generous next to real use (finding one product to simulate, a few description changes), small
  // next to what a loop could cost.
  readLimits: { product: { free: 15, plus: 40 }, skin: { free: 5, plus: 20 } },
  dayZeroDailyCap: 30,
  assistantDailyMessages: 80,
  // About 50 to 80 simulations, at $0.30 to $0.50 each with a new skin profile (PLAN.md, risk 3).
  dailyAiBudget: 25,
};

export const APP_CONFIG_KEYS = Object.keys(DEFAULT_APP_CONFIG) as (keyof AppConfig)[];

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 10_000;

const isTier = (value: unknown): value is { free: number; plus: number } =>
  typeof value === "object" && value !== null && isCount((value as { free?: unknown }).free) && isCount((value as { plus?: unknown }).plus);

/** Whether a stored value fits its key; one that doesn't is ignored (the default stays). */
export function isValidValue(key: keyof AppConfig, value: unknown) {
  const fallback = DEFAULT_APP_CONFIG[key];
  if (typeof fallback === "boolean") return typeof value === "boolean";
  if (typeof fallback === "number") return isCount(value);
  const limits = value as Partial<ReadLimits> | null;
  return typeof limits === "object" && limits !== null && isTier(limits.product) && isTier(limits.skin);
}

/** The stored settings with the day's spending applied. The owner's own switch is never changed. */
export function withBudget(config: AppConfig, spentUsd: number): LiveConfig {
  const overDailyBudget = spentUsd >= config.dailyAiBudget;
  return { ...config, simulationsPaused: config.simulationsPaused || overDailyBudget, overDailyBudget };
}

/** The settings from the stored rows: each valid row replaces its default; unknown keys are ignored. */
export function appConfigFrom(rows: { key: string; value: unknown }[]): { config: AppConfig; ignored: string[] } {
  const config: Record<string, unknown> = { ...DEFAULT_APP_CONFIG };
  const ignored: string[] = [];
  for (const { key, value } of rows) {
    if ((APP_CONFIG_KEYS as string[]).includes(key) && isValidValue(key as keyof AppConfig, value)) config[key] = value;
    else ignored.push(key);
  }
  return { config: config as AppConfig, ignored };
}
