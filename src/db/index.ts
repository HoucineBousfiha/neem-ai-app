// Server-only: import from API routes and Inngest functions, never from app screens.
import { AsyncLocalStorage } from "node:async_hooks";

import { neon, Pool } from "@neondatabase/serverless";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzlePool } from "drizzle-orm/neon-serverless";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

/**
 * Over HTTP every query is its own network call. Use it for `batch` (one call, one transaction)
 * and outside requests (scripts, tests).
 */
export const batchDb = drizzleHttp(neon(databaseUrl), { schema });

// EAS Hosting (Cloudflare Workers) allows a request only about 16 network calls, and a request
// often runs more queries than that. Inside a request, queries share one WebSocket connection
// instead, which counts once. A pool shared across requests breaks on Workers: one per request.
type RequestDb = { db: ReturnType<typeof drizzlePool<typeof schema>>; closed: boolean };
const requestDb = new AsyncLocalStorage<RequestDb>();

/** Runs a request with its own database connection, closed once the response is ready. */
export async function withRequestDatabase<T>(run: () => T | Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: databaseUrl, max: 3 });
  // A dropped idle connection (Neon closing the socket) emits "error" on the pool: unhandled, it
  // would end the whole server process. The query that needed it fails on its own.
  pool.on("error", (err: Error) => console.warn("[db] connection closed:", err.message));
  const store: RequestDb = { db: drizzlePool(pool, { schema }), closed: false };
  try {
    return await requestDb.run(store, run);
  } finally {
    store.closed = true;
    await pool.end().catch(() => {});
  }
}

/** The request's connection when there is one (and it's still open), else HTTP. `batch` is always HTTP. */
export const db = new Proxy(batchDb, {
  get(http, prop) {
    const store = requestDb.getStore();
    const target = (store && !store.closed && prop !== "batch" ? store.db : http) as typeof http;
    const value = Reflect.get(target, prop, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
