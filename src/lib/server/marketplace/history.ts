// Server-only: browsing history (PLAN.md 7.2), the products and shops a buyer opened. Kept on the
// device for everyone, and on the account too when signed in, so it follows them to another phone.

import { sql } from "drizzle-orm";

import { db } from "@/db";

import { type HistoryKind, MAX_HISTORY, type Visit } from "./visits";

const TABLES = {
  products: { history: sql`recently_viewed`, id: sql`product_id`, source: sql`catalog_products` },
  shops: { history: sql`viewed_shops`, id: sql`shop_id`, source: sql`shops` },
} as const;

/** Notes what the device saw on the account, and returns the account's visits from all its devices, newest first. */
export async function recordVisits(userId: string, kind: HistoryKind, visits: Visit[]): Promise<Visit[]> {
  const { history, id, source } = TABLES[kind];
  if (visits.length > 0) {
    const values = sql.join(
      visits.map((visit) => sql`(${visit.slug}::text, ${visit.at}::float8)`),
      sql`, `,
    );
    await db.execute(sql`
      insert into ${history} as h (user_id, ${id}, viewed_at)
      select ${userId}, x.id, to_timestamp(v.at / 1000)
      from (values ${values}) as v(slug, at)
      join ${source} x on x.slug = v.slug
      on conflict (user_id, ${id}) do update set viewed_at = excluded.viewed_at
        -- Nothing newer: nothing written, or two open devices would keep telling each other of a change.
        where excluded.viewed_at > h.viewed_at`);
    await db.execute(sql`
      delete from ${history} where user_id = ${userId} and ${id} not in (
        select ${id} from ${history} where user_id = ${userId} order by viewed_at desc limit ${MAX_HISTORY})`);
  }
  const { rows } = await db.execute<{ slug: string; at: number }>(sql`
    select x.slug, (extract(epoch from h.viewed_at) * 1000)::float8 as at
    from ${history} h join ${source} x on x.id = h.${id}
    where h.user_id = ${userId} order by h.viewed_at desc limit ${MAX_HISTORY}`);
  return rows.map((row) => ({ slug: row.slug, at: Math.round(Number(row.at)) }));
}

/** Forgets the account's visits of one kind. */
export async function clearVisits(userId: string, kind: HistoryKind) {
  await db.execute(sql`delete from ${TABLES[kind].history} where user_id = ${userId}`);
}
