// Server-only: people an admin stopped from writing reviews (PLAN.md 7.11). A block follows the account
// and the phone number of the order, whichever comes back. Ordering is another matter (blocked_phones).

import { sql } from "drizzle-orm";

import { db } from "@/db";

import { refreshShopRating } from "./reviews-rating";

/** The block in force on an order's buyer (`o` is the orders table). */
export const blockOf = sql`select b.reason, b.created_at from review_blocks b where b.unblocked_at is null and (b.phone = o.phone or b.user_id = o.user_id) order by b.created_at limit 1`;

type Person = { user_id: string | null; phone: string };
const samePerson = ({ user_id, phone }: Person) => sql`(o.phone = ${phone} or o.user_id = ${user_id})`;

/**
 * Stops the person who wrote this review from writing or changing any. `hideAll` also hides every review
 * of theirs, this one included, and closes the reports waiting about them. Blocking twice is a success.
 */
export async function blockReviewer(adminId: string, reviewId: string, reason: string, hideAll: boolean): Promise<{ hidden: number } | null> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<Person>(sql`
      select o.user_id, o.phone from reviews r join order_items oi on oi.id = r.order_item_id join orders o on o.id = oi.order_id where r.id = ${reviewId}::uuid`);
    const person = rows[0];
    if (!person) return null;
    // Two admins at once make one block.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`review-block:${person.phone}`}))`);
    const { rows: made } = await tx.execute(sql`
      insert into review_blocks (user_id, phone, reason, blocked_by)
      select ${person.user_id}::text, ${person.phone}::text, ${reason}::text, ${adminId}::text
      where not exists (select 1 from review_blocks where unblocked_at is null and phone = ${person.phone} and user_id is not distinct from ${person.user_id}::text)
      returning id`);
    const log = (action: string, id: string) => tx.execute(sql`insert into admin_actions (admin_id, action, subject_type, subject_id, details) values (${adminId}, ${action}, 'review', ${id}, ${JSON.stringify({ reason })}::jsonb)`);
    if (made.length > 0) await log("reviewer.block", reviewId);
    if (!hideAll) return { hidden: 0 };

    const { rows: hidden } = await tx.execute<{ id: string; shop_id: string }>(sql`
      with mine as (update reviews r set status = 'hidden' from order_items oi join orders o on o.id = oi.order_id
        where oi.id = r.order_item_id and r.status = 'visible' and ${samePerson(person)} returning r.id, r.shop_id),
      logged as (insert into admin_actions (admin_id, action, subject_type, subject_id, details)
        select ${adminId}, 'review.hide', 'review', id::text, ${JSON.stringify({ reason })}::jsonb from mine)
      select id, shop_id from mine`);
    for (const shopId of new Set(hidden.map((review) => review.shop_id))) await refreshShopRating(tx, shopId);
    await tx.execute(sql`
      update content_reports c set status = 'upheld', decision = 'remove', decision_note = ${reason}, decided_by = ${adminId}, decided_at = now()
      where c.kind = 'review' and c.status = 'open' and c.subject_id in (
        select r.id from reviews r join order_items oi on oi.id = r.order_item_id join orders o on o.id = oi.order_id where r.status = 'hidden' and ${samePerson(person)})`);
    return { hidden: hidden.length };
  });
}

/** Lets them write again. Reviews hidden meanwhile stay hidden: each is shown again on its own. */
export async function unblockReviewer(adminId: string, reviewId: string, reason: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<Person>(sql`
      select o.user_id, o.phone from reviews r join order_items oi on oi.id = r.order_item_id join orders o on o.id = oi.order_id where r.id = ${reviewId}::uuid`);
    if (!rows[0]) return false;
    const { rows: lifted } = await tx.execute(sql`
      update review_blocks set unblocked_at = now() where unblocked_at is null and (phone = ${rows[0].phone} or user_id = ${rows[0].user_id}) returning id`);
    if (lifted.length > 0)
      await tx.execute(sql`insert into admin_actions (admin_id, action, subject_type, subject_id, details) values (${adminId}, 'reviewer.unblock', 'review', ${reviewId}, ${JSON.stringify({ reason })}::jsonb)`);
    return true;
  });
}
