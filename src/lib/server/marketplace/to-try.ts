// Server-only: products found on the website, waiting in the app to be seen on oneself (PLAN.md 7.15).
// Simulations run in the app only, so the website hands the product over: kept on the account when
// signed in, else by the product's short code (typed) or its link (a QR code).

import { sql } from "drizzle-orm";

import { db } from "@/db";

/** Enough to recognise it; its page has the shops and prices. */
export type TryProduct = { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null };
/** One that waits, and when it was (last) kept. */
export type WaitingProduct = TryProduct & { keptAt: string };

/** A short list to act on, not another favorites: past this the oldest one leaves. */
const MAX_WAITING = 20;

type Row = { slug: string; name: string; brand: string; images: { path: string }[]; icon: string | null };
const toProduct = (row: Row): TryProduct => ({ slug: row.slug, name: row.name, brand: row.brand, imagePath: row.images[0]?.path ?? null, icon: row.icon });
const PRODUCT = sql`p.slug, p.name, b.name as brand, p.images, c.icon from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id`;
const TRYABLE = sql`p.status = 'published' and p.simulation = 'eligible'`;

/** What waits on the account, newest first. */
export async function productsToTry(userId: string): Promise<WaitingProduct[]> {
  const { rows } = await db.execute<Row & { kept_at: Date | string }>(sql`
    select t.created_at as kept_at, ${PRODUCT} join products_to_try t on t.product_id = p.id
    where t.user_id = ${userId} and ${TRYABLE} order by t.created_at desc limit ${MAX_WAITING}`);
  return rows.map((row) => ({ ...toProduct(row), keptAt: new Date(row.kept_at).toISOString() }));
}

/** Keeps a product for the app (again: back on top). False when it can't be simulated. */
export async function keepToTry(userId: string, slug: string): Promise<boolean> {
  const { rows } = await db.execute(sql`
    insert into products_to_try (user_id, product_id)
    select ${userId}, p.id from catalog_products p where p.slug = ${slug} and ${TRYABLE}
    on conflict (user_id, product_id) do update set created_at = now()
    returning product_id`);
  if (rows.length === 0) return false;
  await db.execute(sql`
    delete from products_to_try where user_id = ${userId} and product_id not in (
      select product_id from products_to_try where user_id = ${userId} order by created_at desc limit ${MAX_WAITING})`);
  return true;
}

export async function forgetToTry(userId: string, slug: string) {
  await db.execute(sql`delete from products_to_try t using catalog_products p where p.id = t.product_id and t.user_id = ${userId} and p.slug = ${slug}`);
}

/** The products a code stands for: one, or (rarely) the few that share it, to choose from. */
export async function productsForCode(code: string): Promise<TryProduct[]> {
  const { rows } = await db.execute<Row>(sql`select ${PRODUCT} where product_try_code(p.id) = ${code} and ${TRYABLE} order by p.created_at limit 5`);
  return rows.map(toProduct);
}
