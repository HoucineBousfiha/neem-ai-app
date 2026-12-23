// Server-only: a buyer's favorites (signed in only, PLAN.md 7.2) and recently viewed products (kept
// on the device for everyone, and on the account too when signed in).

import { sql } from "drizzle-orm";

import { db } from "@/db";

import { type ListingCard, listingCards } from "./catalog";

/** At most this many favorites per account (a list to come back to, not a catalog copy). */
export const MAX_FAVORITES = 200;
/** Recently viewed products kept, newest first. */
export const MAX_RECENT = 20;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
export const isProductSlug = (value: unknown): value is string => typeof value === "string" && SLUG.test(value);

/** A list of product slugs from a request body, or null when it isn't one. */
export function parseSlugs(value: unknown, max: number): string[] | null {
  if (!Array.isArray(value) || value.length > max || !value.every(isProductSlug)) return null;
  return [...new Set(value)];
}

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

/** Cards for the account's favorites that can be bought (in the city, when given), newest first. */
export function favoriteCards(userId: string, cityId: string | null): Promise<ListingCard[]> {
  return listingCards({
    cityId,
    where: sql`exists (select 1 from favorites f where f.user_id = ${userId} and f.product_id = p.id)`,
    order: sql`(select f.created_at from favorites f where f.user_id = ${userId} and f.product_id = p.id) desc`,
    limit: MAX_FAVORITES,
  });
}

/**
 * Notes products a signed-in buyer viewed on the device (`slugs`, newest first) and returns the
 * account's recently viewed products, newest first: what this device and the account's other
 * devices viewed.
 */
export async function recordRecent(userId: string, slugs: string[]): Promise<string[]> {
  if (slugs.length > 0) {
    // Newest first: the first slug gets the latest time.
    const values = sql.join(
      slugs.map((slug, index) => sql`(${slug}::text, ${index}::int)`),
      sql`, `,
    );
    await db.execute(sql`
      insert into recently_viewed (user_id, product_id, viewed_at)
      select ${userId}, p.id, now() - make_interval(secs => v.position)
      from (values ${values}) as v(slug, position)
      join catalog_products p on p.slug = v.slug
      on conflict (user_id, product_id) do update set viewed_at = greatest(recently_viewed.viewed_at, excluded.viewed_at)`);
    await db.execute(sql`
      delete from recently_viewed where user_id = ${userId} and product_id not in (
        select product_id from recently_viewed where user_id = ${userId} order by viewed_at desc limit ${MAX_RECENT})`);
  }
  const { rows } = await db.execute<{ slug: string }>(sql`
    select p.slug from recently_viewed r join catalog_products p on p.id = r.product_id
    where r.user_id = ${userId} order by r.viewed_at desc limit ${MAX_RECENT}`);
  return rows.map((row) => row.slug);
}

/** Cards for these products that can be bought (in the city, when given), in the order given. */
export function cardsForSlugs(slugs: string[], cityId: string | null): Promise<ListingCard[]> {
  if (slugs.length === 0) return Promise.resolve([]);
  const list = sql.join(
    slugs.map((slug) => sql`${slug}`),
    sql`, `,
  );
  return listingCards({
    cityId,
    where: sql`p.slug in (${list})`,
    order: sql`array_position(array[${list}]::text[], p.slug::text)`,
    limit: slugs.length,
  });
}
