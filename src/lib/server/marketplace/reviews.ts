// Server-only: reviews (PLAN.md 7.2). A buyer reviews a delivered order (a member by account, a
// guest by their order link): a rating and optional text per product, and one rating of the shop.
// Saving again changes the review. The shop's rating (shops.rating_avg ×100, rating_count) is the
// average of its reviewed orders' shop ratings, kept up to date in the same transaction. Hidden
// reviews (by an admin) count nowhere.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { canReview, checkReview, type OrderStatus } from "@/shared/marketplace";

import { type OrderKey, whereOf } from "./orders";

export { productReviews, type ProductReview, type ProductReviews } from "./product-reviews";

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
