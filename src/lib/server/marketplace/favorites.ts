// Server-only: a buyer's favorites (signed in only, PLAN.md 7.2).

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { Area } from "@/shared/marketplace/area";

import { type ListingCard, listingCards } from "./catalog";

/** At most this many favorites per account (a list to come back to, not a catalog copy). */
export const MAX_FAVORITES = 200;

/** The account's favorite products, newest first. */
export async function favoriteSlugs(userId: string): Promise<string[]> {
  const { rows } = await db.execute<{ slug: string }>(sql`
    select p.slug from favorites f join catalog_products p on p.id = f.product_id
    where f.user_id = ${userId} order by f.created_at desc`);
  return rows.map((row) => row.slug);
}

/**
 * Adds or removes a favorite. Idempotent. False when there is no such published product (adding) or
 * when the account already keeps the most it can.
 */
export async function setFavorite(userId: string, slug: string, on: boolean): Promise<boolean> {
  if (!on) {
    await db.execute(sql`
      delete from favorites f using catalog_products p
      where f.user_id = ${userId} and f.product_id = p.id and p.slug = ${slug}`);
    return true;
  }
  const { rows } = await db.execute<{ added: boolean }>(sql`
    with product as (
      select id from catalog_products where slug = ${slug} and status = 'published'
    ), inserted as (
      insert into favorites (user_id, product_id)
      select ${userId}, product.id from product
      where (select count(*) from favorites where user_id = ${userId}) < ${MAX_FAVORITES}
      on conflict do nothing
      returning 1
    )
    select exists (select 1 from inserted)
      or exists (select 1 from favorites f join product on product.id = f.product_id where f.user_id = ${userId}) as added`);
  return rows[0]?.added ?? false;
}

/** Cards for the account's favorites that can be bought (in the cities shown), newest first. */
export function favoriteCards(userId: string, area: Area): Promise<ListingCard[]> {
  return listingCards({
    area,
    where: sql`exists (select 1 from favorites f where f.user_id = ${userId} and f.product_id = p.id)`,
    order: sql`(select f.created_at from favorites f where f.user_id = ${userId} and f.product_id = p.id) desc`,
    limit: MAX_FAVORITES,
  });
}

/** Cards for these products that can be bought (in the cities shown), in the order given. */
export function cardsForSlugs(slugs: string[], area: Area): Promise<ListingCard[]> {
  if (slugs.length === 0) return Promise.resolve([]);
  const list = sql.join(
    slugs.map((slug) => sql`${slug}`),
    sql`, `,
  );
  return listingCards({
    area,
    where: sql`p.slug in (${list})`,
    order: sql`array_position(array[${list}]::text[], p.slug::text)`,
    limit: slugs.length,
  });
}
