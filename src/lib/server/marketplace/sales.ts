// Server-only: how a shop is selling (PLAN.md 7.6, seller analytics), from its own orders. A sale is
// an order delivered, so paid (cash on delivery), less what was sent back and refunded; delivery fees aren't counted.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { type LostReason, lostReason, periodRange, SALES_TIME_ZONE, type SalesPeriod, salesBars, type ShopSales, type SoldProduct } from "@/shared/marketplace";

import { memberShop } from "./my-products";

const MAX_BEST = 5;

/** Null when the account has no shop. */
export async function shopSales(userId: string, period: SalesPeriod): Promise<ShopSales | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: SALES_TIME_ZONE });
  const { from, to, beforeFrom, beforeTo } = periodRange(period, today);
  const midnight = (day: string) => sql`(${day}::date::timestamp at time zone ${SALES_TIME_ZONE})`;
  const mine = sql`o.shop_id = ${shop.id}::uuid`;
  // What the buyer kept: a refunded return can be part of an order, which then stays delivered.
  const kept = sql`(i.quantity - coalesce((
    select sum((back->>'quantity')::int) from return_requests r, jsonb_array_elements(r.items) back
    where r.order_id = o.id and r.status = 'refunded' and back->>'orderItemId' = i.id::text), 0))`;
  const [days, placed, best, closed] = await Promise.all([
    db.execute<{ day: string; amount: number; orders: number }>(sql`
      select to_char(o.delivered_at at time zone ${SALES_TIME_ZONE}, 'YYYY-MM-DD') as day,
        sum(${kept} * i.unit_price)::float8 as amount, count(distinct o.id)::int as orders
      from orders o join order_items i on i.order_id = o.id
      where ${mine} and o.status = 'delivered' and o.delivered_at >= ${midnight(beforeFrom)} group by 1`),
    db.execute<{ count: number }>(sql`select count(*)::int as count from orders o where ${mine} and o.created_at >= ${midnight(from)}`),
    db.execute<{ snapshot: { name: string; brand: string; imagePath: string | null }; icon: string | null; units: number; amount: number }>(sql`
      select (array_agg(i.snapshot order by o.delivered_at desc))[1] as snapshot, max(c.icon) as icon,
        sum(${kept})::int as units, sum(${kept} * i.unit_price)::float8 as amount
      from orders o
      join order_items i on i.order_id = o.id
      left join catalog_products p on p.id = i.product_id
      left join categories c on c.id = p.category_id
      where ${mine} and o.status = 'delivered' and o.delivered_at >= ${midnight(from)}
      group by coalesce(i.product_id::text, i.snapshot->>'name')
      having sum(${kept}) > 0
      order by amount desc, units desc limit ${MAX_BEST}`),
    db.execute<{ status: string; reason: string | null; delivered: boolean; count: number }>(sql`
      select o.status, o.cancel_reason as reason, o.delivered_at is not null as delivered, count(*)::int as count
      from orders o where ${mine} and o.status in ('cancelled', 'rejected', 'returned') and o.closed_at >= ${midnight(from)} group by 1, 2, 3`),
  ]);

  const total = (rows: { amount: number; orders: number }[]) => ({ amount: rows.reduce((sum, row) => sum + row.amount, 0), orders: rows.reduce((sum, row) => sum + row.orders, 0) });
  const now = days.rows.filter((row) => row.day >= from);
  const lost = new Map<LostReason, number>();
  for (const row of closed.rows) {
    const reason = lostReason(row);
    lost.set(reason, (lost.get(reason) ?? 0) + row.count);
  }
  return {
    from,
    to,
    sold: total(now),
    before: { from: beforeFrom, to: beforeTo, ...total(days.rows.filter((row) => row.day < from)) },
    received: placed.rows[0]?.count ?? 0,
    bars: salesBars(period, today, now),
    best: best.rows.map(({ snapshot, icon, units, amount }): SoldProduct => ({ name: snapshot.name, brand: snapshot.brand, imagePath: snapshot.imagePath, icon, units, amount })),
    lost: [...lost].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  };
}
