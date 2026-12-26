// Server-only: guest-order safety (PLAN.md 7.6; the rules are in shared/marketplace/order-safety).
// What a number's orders say about it, whether it may order now, and the admin's blocked numbers.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import { BAD_RECORD_REASONS, CONFIRMATION_TIMEOUT_MS, needsCare, type PhoneRecord, RECORD_DAYS, RECORD_MIN_BAD } from "@/shared/marketplace";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Whether this buyer may order now, inside the checkout's transaction. It first waits for any other
 * checkout of the same number or buyer to finish. This tap's own orders don't count: a retry that
 * arrives with the first one still running is then answered by its request id, not refused.
 */
export async function orderingState(tx: Tx, { phone, userId, guestId, requestId }: { phone: string; userId: string | null; guestId: string | null; requestId: string }) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`order-phone:${phone}`}))`);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`order-buyer:${userId ?? guestId}`}))`);
  const { rows } = await tx.execute<{ blocked: boolean; waiting: number }>(sql`
    select exists (select 1 from blocked_phones where phone = ${phone} and unblocked_at is null) as blocked,
      (select count(*)::int from checkouts c
        where (c.phone = ${phone} or ${userId ? sql`c.user_id = ${userId}` : sql`c.guest_id = ${guestId}`})
          and c.request_id <> ${requestId}::uuid
          and c.created_at > now() - ${CONFIRMATION_TIMEOUT_MS / 1000} * interval '1 second'
          and exists (select 1 from orders o where o.checkout_id = c.id and o.status = 'placed')) as waiting`);
  return rows[0]!;
}

const badReasons = sql.join(
  BAD_RECORD_REASONS.map((reason) => sql`${reason}`),
  sql`, `,
);
/** An order that ended badly: no answer, a fake, or a parcel refused at the door (never one returned after delivery). */
const isBad = sql`(o.cancel_reason in (${badReasons}) or (o.status = 'returned' and o.delivered_at is null))`;
const isRecent = sql`o.created_at > now() - ${RECORD_DAYS} * interval '1 day'`;

/** A number's recent record, without the checkout being looked at. */
export async function phoneRecord(phone: string, exceptCheckout: string): Promise<PhoneRecord> {
  const { rows } = await db.execute<PhoneRecord>(sql`
    select count(distinct o.checkout_id) filter (where ${isBad})::int as bad,
      count(distinct o.checkout_id) filter (where o.delivered_at is not null)::int as delivered
    from orders o where o.phone = ${phone} and o.checkout_id <> ${exceptCheckout}::uuid and ${isRecent}`);
  return rows[0]!;
}

export const ADMIN_PHONE_TABS = ["care", "blocked", "all"] as const;
export type AdminPhoneTab = (typeof ADMIN_PHONE_TABS)[number];
export const isAdminPhoneTab = (value: unknown): value is AdminPhoneTab => ADMIN_PHONE_TABS.includes(value as AdminPhoneTab);

export type AdminPhone = {
  /** Names the row in the page's address, so the number itself isn't in it. */
  id: string;
  phone: string;
  names: string[];
  /** Checkouts of the last 180 days, by how they went. */
  recent: { checkouts: number; delivered: number; unreachable: number; fake: number; refused: number };
  /** How many different shops had a bad end with it: one shop alone says less. */
  shops: number;
  /** Shops are warned about it (needsCare). */
  care: boolean;
  lastOrderAt: string | null;
  blocked: { reason: string; at: string; by: string } | null;
};

/** Numbers that need care, the blocked ones, or any (`q`: some of its digits), latest order first. */
export async function adminPhones(tab: AdminPhoneTab, q: string): Promise<AdminPhone[]> {
  // A phone typed the Moroccan way (06…) matches the stored +2126…
  const digits = q.replace(/\D/g, "").replace(/^(212|0)/, "");
  if (q.trim() && digits.length < 4) return [];
  const filter =
    tab === "blocked" ? sql`b.id is not null` : tab === "care" ? sql`b.id is null and coalesce(r.bad, 0) >= ${RECORD_MIN_BAD} and r.bad > r.delivered` : sql`true`;
  const { rows } = await db.execute<{
    id: string;
    phone: string;
    names: string[] | null;
    checkouts: number | null;
    delivered: number | null;
    bad: number | null;
    unreachable: number | null;
    fake: number | null;
    refused: number | null;
    shops: number | null;
    last_order_at: Date | string | null;
    reason: string | null;
    blocked_at: Date | string | null;
    blocked_by: string | null;
  }>(sql`
    with record as (
      select o.phone, array_agg(distinct o.contact_name) as names, max(o.created_at) as last_order_at,
        count(distinct o.checkout_id) filter (where ${isRecent})::int as checkouts,
        count(distinct o.checkout_id) filter (where ${isRecent} and o.delivered_at is not null)::int as delivered,
        count(distinct o.checkout_id) filter (where ${isRecent} and ${isBad})::int as bad,
        count(distinct o.checkout_id) filter (where ${isRecent} and o.cancel_reason = 'unreachable')::int as unreachable,
        count(distinct o.checkout_id) filter (where ${isRecent} and o.cancel_reason = 'fake_order')::int as fake,
        count(distinct o.checkout_id) filter (where ${isRecent} and o.status = 'returned' and o.delivered_at is null)::int as refused,
        count(distinct o.shop_id) filter (where ${isRecent} and ${isBad})::int as shops
      from orders o group by o.phone
    )
    select md5(coalesce(r.phone, b.phone)) as id, coalesce(r.phone, b.phone) as phone, r.names, r.last_order_at, r.checkouts, r.delivered, r.bad,
      r.unreachable, r.fake, r.refused, r.shops, b.reason, b.created_at as blocked_at,
      coalesce(nullif(concat_ws(' ', u.first_name, u.last_name), ''), u.email, 'Former admin') as blocked_by
    from record r
    full join (select * from blocked_phones where unblocked_at is null) b on b.phone = r.phone
    left join users u on u.id = b.blocked_by
    where ${filter} ${digits ? sql`and coalesce(r.phone, b.phone) like ${`%${digits}%`}` : sql``}
    order by coalesce(r.last_order_at, b.created_at) desc
    limit 200`);
  return rows.map((row) => ({
    id: row.id,
    phone: row.phone,
    names: row.names ?? [],
    recent: { checkouts: row.checkouts ?? 0, delivered: row.delivered ?? 0, unreachable: row.unreachable ?? 0, fake: row.fake ?? 0, refused: row.refused ?? 0 },
    shops: row.shops ?? 0,
    care: needsCare({ bad: row.bad ?? 0, delivered: row.delivered ?? 0 }),
    lastOrderAt: row.last_order_at ? new Date(row.last_order_at).toISOString() : null,
    blocked: row.reason && row.blocked_at ? { reason: row.reason, at: new Date(row.blocked_at).toISOString(), by: row.blocked_by ?? "Former admin" } : null,
  }));
}

/** Stops a number from placing new orders; its orders under way go on. The same again is a success. */
export async function blockPhone(adminId: string, phone: string, reason: string) {
  const { rows } = await db.execute<{ id: string }>(sql`
    insert into blocked_phones (phone, reason, blocked_by) values (${phone}, ${reason}, ${adminId})
    on conflict (phone) where unblocked_at is null do nothing returning id`);
  if (rows[0]) await logAdminAction(adminId, "phone.block", { type: "blocked_phone", id: rows[0].id }, { reason });
  return { repeat: !rows[0] };
}

/** Lets a number order again. */
export async function unblockPhone(adminId: string, phone: string) {
  const { rows } = await db.execute<{ id: string }>(sql`
    update blocked_phones set unblocked_at = now() where phone = ${phone} and unblocked_at is null returning id`);
  if (rows[0]) await logAdminAction(adminId, "phone.unblock", { type: "blocked_phone", id: rows[0].id });
  return { repeat: !rows[0] };
}
