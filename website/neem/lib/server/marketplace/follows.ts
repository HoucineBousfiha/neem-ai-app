// Copied from src/lib/server/marketplace/follows.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Server-only: the shops a buyer follows (signed in only, PLAN.md 7.6), and what is new in them.

import { sql } from "drizzle-orm";

import { db } from "@neem/db";
import type { Area } from "@neem/shared/marketplace/area";

import { type ListingCard, listingCards, type ShopSummary, shopsForSlugs } from "./catalog";

/** At most this many shops per account. */
export const MAX_FOLLOWS = 200;
/** A product stays new this long after the shop put it on sale. */
const NEW_FOR_DAYS = 30;
const MAX_NEW = 20;

export type Follows = {
  /** Every shop followed, the last one first (the Follow buttons). */
  slugs: string[];
  /** Those open now, in the same order. */
  shops: ShopSummary[];
  /** What they put on sale lately, newest first, in the cities shown. */
  newest: ListingCard[];
};

export async function follows(userId: string, area: Area): Promise<Follows> {
  const { rows } = await db.execute<{ slug: string }>(sql`
    select s.slug from followed_shops f join shops s on s.id = f.shop_id
    where f.user_id = ${userId} order by f.created_at desc`);
  const slugs = rows.map((row) => row.slug);
  if (slugs.length === 0) return { slugs, shops: [], newest: [] };
  const [shops, newest] = await Promise.all([
    shopsForSlugs(slugs),
    listingCards({
      area,
      from: sql`o.shop_id in (select shop_id from followed_shops where user_id = ${userId}) and o.created_at > now() - make_interval(days => ${NEW_FOR_DAYS})`,
      order: sql`best.offered_at desc`,
      limit: MAX_NEW,
    }),
  ]);
  return { slugs, shops: shops.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug)), newest };
}

/** Follows a shop or stops. Idempotent. False when no shop is open at this slug, or the account follows the most it can. */
export async function setFollow(userId: string, slug: string, on: boolean): Promise<boolean> {
  if (!on) {
    await db.execute(sql`delete from followed_shops f using shops s where f.user_id = ${userId} and f.shop_id = s.id and s.slug = ${slug}`);
    return true;
  }
  const { rows } = await db.execute<{ added: boolean }>(sql`
    with shop as (
      select id from shops where slug = ${slug} and status = 'approved'
    ), inserted as (
      insert into followed_shops (user_id, shop_id)
      select ${userId}, shop.id from shop
      where (select count(*) from followed_shops where user_id = ${userId}) < ${MAX_FOLLOWS}
      on conflict do nothing
      returning 1
    )
    select exists (select 1 from inserted)
      or exists (select 1 from followed_shops f join shop on shop.id = f.shop_id where f.user_id = ${userId}) as added`);
  return rows[0]?.added ?? false;
}
