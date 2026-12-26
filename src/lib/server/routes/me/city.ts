import { sql } from "drizzle-orm";

import { db } from "@/db";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { cityOf } from "@/lib/server/marketplace/catalog";

/** The city this person buys from, for every device they use (PLAN.md 7.13). */
export async function PUT(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const cityId = cityOf(((await request.json().catch(() => null)) as { cityId?: unknown } | null)?.cityId);
  if (!cityId) return error("invalid_city", 400);
  const { rows } = await db.execute<{ known: boolean }>(sql`
    with city as (select id from cities where id = ${cityId} and active),
    saved as (update users set city_id = city.id, updated_at = now() from city where users.id = ${userId} and users.deleted_at is null and users.city_id is distinct from city.id)
    select exists (select 1 from city) as known`);
  return rows[0]?.known ? new Response(null, { status: 204 }) : error("invalid_city", 400);
}
