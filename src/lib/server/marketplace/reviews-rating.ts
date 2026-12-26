// Server-only: a shop's rating, from its visible reviews.

import { sql } from "drizzle-orm";

import type { db } from "@/db";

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
