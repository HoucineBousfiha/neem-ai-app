// Reads and changes the settings in `app_config` (switches and daily limits; see
// src/lib/server/app-config-values.ts). The server picks a change up within 30 seconds.
//   npm run config                                   (every setting, and which are stored)
//   npm run config -- set simulationsPaused true     (pause new simulations)
//   npm run config -- set plusDailySimulations 3
//   npm run config -- set readLimits '{"product":{"free":10,"plus":40},"skin":{"free":5,"plus":20}}'
//   npm run config -- reset simulationsPaused         (back to the default)
// Uses DATABASE_URL from .env: point it at the database you mean to change.
import { neon } from "@neondatabase/serverless";

import { APP_CONFIG_KEYS, type AppConfig, appConfigFrom, DEFAULT_APP_CONFIG, isValidValue } from "../src/lib/server/app-config-values.ts";

process.loadEnvFile();
const sql = neon(process.env.DATABASE_URL!);

const [command, key, raw] = process.argv.slice(2);

const knownKey = (value: string | undefined): value is keyof AppConfig => (APP_CONFIG_KEYS as string[]).includes(value ?? "");

if (command === "set") {
  if (!knownKey(key)) throw new Error(`Unknown setting "${key}". One of: ${APP_CONFIG_KEYS.join(", ")}`);
  let value: unknown;
  try {
    value = JSON.parse(raw ?? "");
  } catch {
    throw new Error(`The value must be JSON (true, 3, or an object in quotes), not ${raw}`);
  }
  if (!isValidValue(key, value)) throw new Error(`${JSON.stringify(value)} isn't a valid ${key} (default: ${JSON.stringify(DEFAULT_APP_CONFIG[key])})`);
  await sql`
    insert into app_config (key, value, updated_at) values (${key}, ${JSON.stringify(value)}::jsonb, now())
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  console.log(`${key} = ${JSON.stringify(value)}`);
} else if (command === "reset") {
  if (!knownKey(key)) throw new Error(`Unknown setting "${key}". One of: ${APP_CONFIG_KEYS.join(", ")}`);
  await sql`delete from app_config where key = ${key}`;
  console.log(`${key} = ${JSON.stringify(DEFAULT_APP_CONFIG[key])} (default)`);
} else if (command) {
  throw new Error(`Unknown command "${command}": use set or reset, or nothing to list`);
}

const rows = (await sql`select key, value, updated_at from app_config`) as { key: string; value: unknown; updated_at: string }[];
const { config, ignored } = appConfigFrom(rows);
console.log("\nSettings in effect:");
for (const name of APP_CONFIG_KEYS) {
  const row = rows.find((r) => r.key === name && !ignored.includes(name));
  console.log(`  ${name.padEnd(24)} ${JSON.stringify(config[name])}${row ? `   (set ${new Date(row.updated_at).toISOString()})` : ""}`);
}
if (ignored.length > 0) console.log(`\nIgnored (unknown or invalid): ${ignored.join(", ")}`);
