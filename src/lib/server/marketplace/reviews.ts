// Server-only: reviews (PLAN.md 7.2). A buyer reviews a delivered order (a member by account, a
// guest by their order link): a rating and optional text per product, and one rating of the shop.
// Saving again changes the review. The shop's rating (shops.rating_avg ×100, rating_count) is the
// average of its reviewed orders' shop ratings, kept up to date in the same transaction. Hidden
// reviews (by an admin) count nowhere.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { canReview, checkReview, type OrderStatus, reviewerName } from "@/shared/marketplace";

import { type OrderKey, whereOf } from "./orders";

export type SaveReviewResult = { status: "saved" } | { status: "not_found" } | { status: "closed" } | { status: "invalid"; problem: "shop_rating" | "item_rating" | "text" };

export async function saveReview(key: OrderKey, body: unknown, locale: string): Promise<SaveReviewResult> {
  const where = await whereOf(key);
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; status: OrderStatus; delivered_at: Date | string | null; shop_id: string; user_id: string | null }>(sql`
      select o.id, o.status, o.delivered_at, o.shop_id, o.user_id from orders o where ${where} for update`);
    const order = rows[0];
    if (!order) return { status: "not_found" };
    if (!canReview(order.status, order.delivered_at === null ? null : new Date(order.delivered_at), new Date())) return { status: "closed" };

    const { rows: items } = await tx.execute<{ id: string; product_id: string }>(sql`
      select id, product_id from order_items where order_id = ${order.id}::uuid and product_id is not null order by id`);
    if (items.length === 0) return { status: "closed" };
    const check = checkReview(body, items.map((item) => item.id));
    if (!check.ok) return { status: "invalid", problem: check.problem };

    for (const item of check.review.items) {
      const productId = items.find((candidate) => candidate.id === item.id)!.product_id;
      await tx.execute(sql`
        insert into reviews (order_item_id, user_id, product_id, shop_id, product_rating, shop_rating, text, locale)
        values (${item.id}::uuid, ${order.user_id}, ${productId}::uuid, ${order.shop_id}::uuid, ${item.rating}, ${check.review.shopRating}, ${item.text}, ${locale})
        on conflict (order_item_id) do update set
          product_rating = excluded.product_rating, shop_rating = excluded.shop_rating, text = excluded.text, locale = excluded.locale`);
    }

    await refreshShopRating(tx, order.shop_id);
    return { status: "saved" };
  });
}

type Executor = Pick<typeof db, "execute">;

/**
 * Recomputes a shop's rating from its visible reviews: one vote per reviewed order (an order with
 * three products rates its shop once). Run in the transaction that changed a review.
 */
export async function refreshShopRating(tx: Executor, shopId: string) {
  await tx.execute(sql`
    update shops s set rating_avg = agg.avg, rating_count = agg.count
    from (
      select round(avg(per_order.rating) * 100)::int as avg, count(*)::int as count
      from (
        select distinct on (oi.order_id) r.shop_rating as rating
        from reviews r join order_items oi on oi.id = r.order_item_id
        where r.shop_id = ${shopId}::uuid and r.status = 'visible'
        order by oi.order_id
      ) per_order
    ) agg
    where s.id = ${shopId}::uuid`);
}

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
  const { rows: products } = await db.execute<{ id: string }>(sql`select id from catalog_products where slug = ${slug} and status = 'published'`);
  const product = products[0];
  if (!product) return null;

  const { rows: stats } = await db.execute<{ rating: number; count: number }>(sql`
    select product_rating as rating, count(*)::int as count from reviews
    where product_id = ${product.id}::uuid and status = 'visible' group by product_rating`);
  const distribution: ProductReviews["distribution"] = [0, 0, 0, 0, 0];
  let total = 0;
  let sum = 0;
  for (const row of stats) {
    distribution[5 - row.rating] = row.count;
    total += row.count;
    sum += row.rating * row.count;
  }

  const beforeDate = before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null;
  const { rows } = await db.execute<{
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
    where r.product_id = ${product.id}::uuid and r.status = 'visible'
      ${beforeDate ? sql`and r.created_at < ${beforeDate}` : sql``}
    order by r.created_at desc
    limit ${limit + 1}`);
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
