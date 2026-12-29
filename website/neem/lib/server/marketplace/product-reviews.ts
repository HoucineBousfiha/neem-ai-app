// Copied from src/lib/server/marketplace/product-reviews.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Server-only: a product's reviews as buyers read them (PLAN.md 7.2), shared with the website (npm
// run web:sync). Writing them is in reviews.ts.

import { sql } from "drizzle-orm";

import { db } from "@neem/db";
import { reviewerName } from "@neem/shared/marketplace";

export type ProductReview = {
  id: string;
  author: string;
  rating: number;
  text: string | null;
  /** The language it was written in. */
  locale: string;
  variant: string;
  shop: string;
  createdAt: string;
};

export type ProductReviews = {
  /** ×100, null until the first review. */
  ratingAvg: number | null;
  count: number;
  /** How many reviews gave 5, 4, 3, 2 and 1 stars. */
  distribution: [number, number, number, number, number];
  reviews: ProductReview[];
  /** Pass as `before` for the next page; null on the last. */
  next: string | null;
};

const PAGE = 10;

/** A product's rating, how the stars spread, and its reviews, newest first, a page at a time. */
export async function productReviews(slug: string, before: string | null, limit = PAGE): Promise<ProductReviews | null> {
  const beforeDate = before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null;
  // Read by its slug in all three, so they leave together: one trip to the database, not three.
  const id = sql`(select id from catalog_products where slug = ${slug} and status = 'published')`;
  const [{ rows: products }, { rows: stats }, { rows }] = await Promise.all([
    db.execute<{ id: string }>(sql`select id from catalog_products where slug = ${slug} and status = 'published'`),
    db.execute<{ rating: number; count: number }>(sql`
      select product_rating as rating, count(*)::int as count from reviews
      where product_id = ${id} and status = 'visible' group by product_rating`),
    db.execute<{
      id: string;
      product_rating: number;
      text: string | null;
      locale: string;
      created_at: Date | string;
      contact_name: string;
      variant: string;
      shop_name: string;
    }>(sql`
      select r.id, r.product_rating, r.text, r.locale, r.created_at, o.contact_name, oi.snapshot->>'variant' as variant, s.name as shop_name
      from reviews r
      join order_items oi on oi.id = r.order_item_id
      join orders o on o.id = oi.order_id
      join shops s on s.id = r.shop_id
      where r.product_id = ${id} and r.status = 'visible'
        ${beforeDate ? sql`and r.created_at < ${beforeDate}` : sql``}
      order by r.created_at desc
      limit ${limit + 1}`),
  ]);
  if (!products[0]) return null;

  const distribution: ProductReviews["distribution"] = [0, 0, 0, 0, 0];
  let total = 0;
  let sum = 0;
  for (const row of stats) {
    distribution[5 - row.rating] = row.count;
    total += row.count;
    sum += row.rating * row.count;
  }
  const page = rows.slice(0, limit);
  return {
    ratingAvg: total > 0 ? Math.round((sum / total) * 100) : null,
    count: total,
    distribution,
    reviews: page.map((row) => ({
      id: row.id,
      author: reviewerName(row.contact_name),
      rating: row.product_rating,
      text: row.text,
      locale: row.locale,
      variant: row.variant,
      shop: row.shop_name,
      createdAt: new Date(row.created_at).toISOString(),
    })),
    next: rows.length > limit ? new Date(page[page.length - 1]!.created_at).toISOString() : null,
  };
}
