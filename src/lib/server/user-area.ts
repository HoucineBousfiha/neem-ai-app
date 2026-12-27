// Server-only: the cities a person looks at and where their orders go, on their account (PLAN.md 7.17).

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Area } from "@/shared/marketplace/area";

/** Saves both. Cities Neem doesn't serve are left out; false when the delivery city is one of them. */
export async function saveArea(userId: string, { city, shown }: Area): Promise<boolean> {
  if (!city) return false;
  const others = shown === null ? ["all"] : shown.filter((id) => id !== city);
  const list = sql`array[${sql.join(others.map((id) => sql`${id}`), sql`, `)}]::text[]`;
  return save(
    userId,
    city,
    sql`(select array_agg(o.id order by o.at) from unnest(${list}) with ordinality as o(id, at) where o.id = 'all' or exists (select 1 from cities c where c.id = o.id and c.active))`,
  );
}

/**
 * Only where orders go: what apps from before several cities send. One city shown becomes this one;
 * several (or all) stay, with this one among them.
 */
export const saveDeliveryCity = (userId: string, city: string) =>
  save(
    userId,
    city,
    sql`(case when users.shown_cities is null or 'all' = any(users.shown_cities) then users.shown_cities
      else nullif(array_remove(array_append(array_remove(users.shown_cities, users.city_id), users.city_id), ${city}), '{}') end)`,
  );

async function save(userId: string, city: string, shown: ReturnType<typeof sql>) {
  const { rows } = await db.execute<{ known: boolean }>(sql`
    with city as (select id from cities where id = ${city} and active),
    saved as (
      update users set city_id = city.id, shown_cities = ${shown}, updated_at = now() from city
      where users.id = ${userId} and users.deleted_at is null and (users.city_id is distinct from city.id or users.shown_cities is distinct from ${shown}))
    select exists (select 1 from city) as known`);
  return rows[0]?.known ?? false;
}
