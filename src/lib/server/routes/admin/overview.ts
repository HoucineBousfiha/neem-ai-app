import { sql } from "drizzle-orm";

import { db } from "@/db";
import { requireAdmin } from "@/lib/server/admin";
import { noStore } from "@/lib/server/http";

export type AdminOverviewResponse = {
  /** What waits for an admin. */
  queues: { shops: number; verifications: number; products: number; corrections: number; disputes: number };
  /** How the marketplace is doing. Money in centimes. */
  totals: {
    openOrders: number;
    ordersLast7Days: number;
    deliveredLast30Days: number;
    liveShops: number;
    publishedProducts: number;
    liveOffers: number;
    outOfStock: number;
    users: number;
    usersLast7Days: number;
  };
  /** Orders placed on each of the last 30 days (Morocco's days), oldest first. */
  days: { day: string; orders: number }[];
};

/** The admin dashboard's first page (website, English): the review queues, totals and orders by day. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;

  const [counts, days] = await Promise.all([
    db.execute<AdminOverviewResponse>(sql`
      select
        json_build_object(
          'shops', (select count(*) from shops where status = 'pending'),
          'verifications', (select count(*) from shop_verifications where status = 'pending'),
          'products', (select count(*) from catalog_products where status = 'pending_review'),
          'corrections', (select count(*) from product_corrections where status = 'open'),
          'disputes', (select count(*) from return_requests where status = 'disputed')
        ) as queues,
        json_build_object(
          'openOrders', (select count(*) from orders where status in ('placed', 'confirmed', 'shipped')),
          'ordersLast7Days', (select count(*) from orders where created_at >= now() - interval '7 days'),
          'deliveredLast30Days', (select coalesce(sum(total), 0) from orders where status = 'delivered' and delivered_at >= now() - interval '30 days'),
          'liveShops', (select count(*) from shops where status = 'approved'),
          'publishedProducts', (select count(*) from catalog_products where status = 'published'),
          'liveOffers', (select count(*) from offers where status = 'live'),
          'outOfStock', (select count(*) from offers o where o.status = 'live' and not exists (select 1 from offer_variants ov where ov.offer_id = o.id and ov.active and ov.stock > ov.reserved)),
          'users', (select count(*) from users where deleted_at is null),
          'usersLast7Days', (select count(*) from users where deleted_at is null and created_at >= now() - interval '7 days')
        ) as totals`),
    db.execute<{ day: string; orders: number }>(sql`
      select to_char(d.day, 'YYYY-MM-DD') as day, count(o.id)::int as orders
      from generate_series((now() at time zone 'Africa/Casablanca')::date - 29, (now() at time zone 'Africa/Casablanca')::date, interval '1 day') as d(day)
      left join orders o on (o.created_at at time zone 'Africa/Casablanca')::date = d.day::date
      group by d.day order by d.day`),
  ]);
  const { queues, totals } = counts.rows[0];
  return Response.json({ queues, totals, days: days.rows } satisfies AdminOverviewResponse, { headers: noStore });
}
