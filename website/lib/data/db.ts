// Server-only read access to Neon for public pages (PLAN.md 7.2–7.3). The website never writes:
// carts, checkout, orders, sellers and admin go through the Expo API with the Clerk session token.
// Use a read-only Postgres role here (NEON_READONLY_DATABASE_URL; see .env.example), and export
// only SELECT helpers from lib/data, never this client.
import "server-only";

import * as schema from "@neem/db/schema";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

export { schema };

type ReadDb = ReturnType<typeof drizzle<typeof schema>>;
let client: ReadDb | null = null;

/** The HTTP client (one fetch per query, fine on Workers), made on first use so builds need no URL. */
export function readDb(): ReadDb {
  if (client) return client;
  const url = process.env.NEON_READONLY_DATABASE_URL;
  if (!url) throw new Error("NEON_READONLY_DATABASE_URL is not set (website/.env.example)");
  client = drizzle(neon(url), { schema });
  return client;
}
