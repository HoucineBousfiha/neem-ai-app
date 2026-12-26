// Server-only: promotions as SQL, for the queries that show one (PLAN.md 7.6).

import { sql, type SQL } from "drizzle-orm";

import { SALES_TIME_ZONE } from "@/shared/marketplace";

/** A promotion's first and last day in Morocco ("2026-12-26"), over `pr`. */
export const firstDay = sql`to_char(pr.starts_at at time zone ${SALES_TIME_ZONE}, 'YYYY-MM-DD')`;
export const lastDay = sql`to_char((pr.ends_at - interval '1 second') at time zone ${SALES_TIME_ZONE}, 'YYYY-MM-DD')`;

/** The promotion an offer is in now, or the next one (`ListingPromotion`), else null. `offerId` is its id column. */
export const offerPromotion = (offerId: SQL) => sql`(
  select json_build_object('percent', pr.percent, 'from', ${firstDay}, 'to', ${lastDay}, 'running', pr.starts_at <= now())
  from promotion_offers po join promotions pr on pr.id = po.promotion_id
  where po.offer_id = ${offerId} and pr.stopped_at is null and pr.ends_at > now()
  order by pr.starts_at limit 1)`;
