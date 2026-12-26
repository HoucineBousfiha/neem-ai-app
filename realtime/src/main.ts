import { verifyToken } from "@clerk/backend";
import { neon } from "@neondatabase/serverless";

import { createLiveServer } from "./server.ts";

const need = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

const sql = neon(need("DATABASE_URL"));
const secretKey = need("CLERK_SECRET_KEY");
const jwtKey = process.env.CLERK_JWT_KEY || undefined;
// Production, its www, the local website (as src/lib/server/cors.ts), and WEB_ORIGINS.
const origins = ["https://neemai.app", "https://www.neemai.app", "http://localhost:3000", ...(process.env.WEB_ORIGINS ?? "").split(",").map((origin) => origin.trim())].filter(Boolean);
const log = (message: string, err?: unknown) => console.warn(`[live] ${message}`, err instanceof Error ? err.message : (err ?? ""));

const server = createLiveServer({
  secret: need("REALTIME_SECRET"),
  origins,
  log,
  verify: async (token) => {
    try {
      return (await verifyToken(token, { secretKey, jwtKey })).sub;
    } catch {
      return null;
    }
  },
  places: async (userId) => {
    const [row] = await sql`select (select shop_id from shop_members where user_id = ${userId}) as shop, exists(select 1 from admins where user_id = ${userId}) as admin`;
    return { shopId: (row?.shop as string | null) ?? null, admin: row?.admin === true };
  },
  take: async () => (await sql`delete from live_events where id in (select id from live_events order by id limit 5000 for update skip locked) returning topic`).map((row) => row.topic as string),
});

// Notes from while the server was off: everyone reads again as they connect, so they say nothing new.
await sql`delete from live_events where created_at < now() - interval '1 minute'`.catch((err: unknown) => log("clearing old notes failed", err));
const port = await server.listen(Number(process.env.PORT ?? 8090));
console.log(`[live] listening on ${port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    void server.close().finally(() => process.exit(0));
  });
