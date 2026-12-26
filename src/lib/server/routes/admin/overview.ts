import { sql } from "drizzle-orm";

import { db } from "@/db";
import { requireAdmin } from "@/lib/server/admin";
import { aiDay, getAppConfig } from "@/lib/server/app-config";
import { OPEN_REPORTS } from "@/lib/server/content-reports";
import { noStore } from "@/lib/server/http";

export type AdminOverviewResponse = {
  /** What waits for an admin. */
  queues: { shops: number; verifications: number; products: number; corrections: number; reports: number; disputes: number };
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
  /** What the AI costs, in US dollars, and whether new simulations are paused: by the day's budget, or by the switch. */
  ai: { today: number; last30Days: number; budget: number; paused: "budget" | "switch" | null };
  /** Orders placed on each of the last 30 days (Morocco's days), oldest first. */
  days: { day: string; orders: number }[];
};

/** The admin dashboard's first page (website, English): the review queues, totals and orders by day. */
export async function GET(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;

  const [counts, days, config] = await Promise.all([
    db.execute<AdminOverviewResponse>(sql`
      select
        json_build_object(
          'shops', (select count(*) from shops where status = 'pending'),
          'verifications', (select count(*) from shop_verifications where status = 'pending'),
          'products', (select count(*) from catalog_products where status = 'pending_review'),
          'corrections', (select count(*) from product_corrections where status = 'open'),
          'reports', ${OPEN_REPORTS},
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
        ) as totals,
        (select json_build_object('today', coalesce(sum(cost_micros) filter (where day = ${aiDay}), 0) / 1e6, 'last30Days', coalesce(sum(cost_micros), 0) / 1e6)
          from ai_costs where day > ${aiDay} - 30) as ai`),
    db.execute<{ day: string; orders: number }>(sql`
      select to_char(d.day, 'YYYY-MM-DD') as day, count(o.id)::int as orders
      from generate_series((now() at time zone 'Africa/Casablanca')::date - 29, (now() at time zone 'Africa/Casablanca')::date, interval '1 day') as d(day)
      left join orders o on (o.created_at at time zone 'Africa/Casablanca')::date = d.day::date
      group by d.day order by d.day`),
    getAppConfig(),
  ]);
  const { queues, totals, ai } = counts.rows[0];
  const paused = config.overDailyBudget ? "budget" : config.simulationsPaused ? "switch" : null;
  return Response.json({ queues, totals, ai: { ...ai, budget: config.dailyAiBudget, paused }, days: days.rows } satisfies AdminOverviewResponse, { headers: noStore });
}
