// Server-only: the order jobs (PLAN.md 7.2). An order the shop hasn't confirmed within 48 hours is
// cancelled and its stock goes back on sale; a delivered order closes once its return window ends
// (unless a return is still open on it). Run on a schedule from Inngest.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { CONFIRMATION_TIMEOUT_MS, confirmationExpired, type OrderStatus, RETURN_WINDOW_MS, TIMEOUT_REASON } from "@/shared/marketplace";

/** Placed orders past the confirmation time, oldest first. */
export async function expiredOrderNumbers(limit: number) {
  const { rows } = await db.execute<{ number: string }>(sql`
    select number from orders
    where status = 'placed' and created_at <= now() - make_interval(secs => ${CONFIRMATION_TIMEOUT_MS / 1000})
    order by created_at limit ${limit}`);
  return rows.map((row) => row.number);
}

/**
 * Cancels one timed-out order: status, reason, an event by the system, and its reserved stock back
 * on sale, in one transaction. False when it isn't due any more (the shop confirmed it meanwhile).
 */
export async function expireOrder(number: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; status: OrderStatus; created_at: Date | string }>(sql`
      select id, status, created_at from orders where number = ${number} for update`);
    const order = rows[0];
    if (!order || !confirmationExpired(order.status, new Date(order.created_at), new Date())) return false;
    await tx.execute(sql`
      update orders set status = 'cancelled', cancel_reason = ${TIMEOUT_REASON}, closed_at = now(), updated_at = now()
      where id = ${order.id}::uuid`);
    await tx.execute(sql`
      update offer_variants ov set reserved = greatest(ov.reserved - items.quantity, 0)
      from (select offer_variant_id, sum(quantity)::int as quantity from order_items
            where order_id = ${order.id}::uuid and offer_variant_id is not null group by offer_variant_id) items
      where ov.id = items.offer_variant_id`);
    await tx.execute(sql`insert into order_events (order_id, status, actor) values (${order.id}::uuid, 'cancelled', 'system')`);
    return true;
  });
}

/**
 * Closes delivered orders whose return window has ended, unless a return on them is still being
 * decided or a refund is owed. Returns how many closed.
 */
export async function closeReturnWindows() {
  const { rows } = await db.execute<{ id: string }>(sql`
    update orders o set closed_at = now(), updated_at = now()
    where o.status = 'delivered' and o.closed_at is null
      and o.delivered_at <= now() - make_interval(secs => ${RETURN_WINDOW_MS / 1000})
      and not exists (
        select 1 from return_requests r
        where r.order_id = o.id and r.status in ('requested', 'accepted', 'disputed', 'resolved_buyer'))
    returning o.id`);
  return rows.length;
}
