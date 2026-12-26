// Server-only: the morning email to each member of a shop (PLAN.md 7.14), about what waits for the
// shop. Sent through Resend, and only once SELLER_DAILY_EMAIL is "on"; run from Inngest.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { dailyShopEmail } from "@/lib/server/daily-shop-email";
import { emailConfigured, sendEmail } from "@/lib/server/resend";
import { website } from "@/lib/server/website";
import { RETURN_NEEDS_SHOP, type ShopTodo, worthAnEmail } from "@/shared/marketplace";

/** Off until the owner turns it on: nothing is sent, and the setting isn't shown. */
export const dailyEmailsOn = process.env.SELLER_DAILY_EMAIL === "on" && emailConfigured;

type Row = { user_id: string; email: string; first_name: string | null; locale: string | null; shop: string; confirm: number; oldest: string | null; ship: number; returns: number; messages: number; sold_out: number };

/** Who gets the email, with what waits for their shop: everyone, or one person. */
async function readTodos(userId?: string) {
  const answering = sql.join(RETURN_NEEDS_SHOP.map((status) => sql`${status}`), sql`, `);
  const { rows } = await db.execute<Row>(sql`
    with member as (
      select m.shop_id, m.user_id, u.email, u.first_name, u.locale, s.name as shop
      from shop_members m join shops s on s.id = m.shop_id join users u on u.id = m.user_id
      where m.daily_email and s.status = 'approved' and u.email is not null and u.deleted_at is null ${userId ? sql`and m.user_id = ${userId}` : sql``}),
    shop as (select distinct shop_id as id from member),
    todo as (
      select shop.id, o.confirm, o.oldest, o.ship, r.returns, c.messages, p.sold_out
      from shop
      cross join lateral (select count(*) filter (where status = 'placed')::int as confirm, min(created_at) filter (where status = 'placed') as oldest, count(*) filter (where status = 'confirmed')::int as ship
        from orders where shop_id = shop.id and status in ('placed', 'confirmed')) o
      cross join lateral (select count(*)::int as returns from return_requests q join orders x on x.id = q.order_id where x.shop_id = shop.id and q.status in (${answering})) r
      cross join lateral (select count(*)::int as messages from shop_chats h where h.shop_id = shop.id and h.shop_blocked_at is null
        and exists (select 1 from shop_messages m where m.chat_id = h.id and m.sent_from = 'buyer' and m.removed_at is null and m.created_at > coalesce(h.shop_read_at, '-infinity'))) c
      cross join lateral (select count(*)::int as sold_out from offers f join catalog_products k on k.id = f.product_id where f.shop_id = shop.id and f.status = 'live' and k.status = 'published'
        and not exists (select 1 from offer_variants v where v.offer_id = f.id and v.active and v.stock > v.reserved)) p)
    select m.user_id, m.email, m.first_name, m.locale, m.shop, t.confirm, t.oldest, t.ship, t.returns, t.messages, t.sold_out
    from member m join todo t on t.id = m.shop_id`);
  return rows.map((row) => ({
    userId: row.user_id,
    email: row.email,
    firstName: row.first_name,
    locale: row.locale,
    shop: row.shop,
    todo: { confirm: row.confirm, oldestOrderAt: row.oldest ? new Date(row.oldest).toISOString() : null, ship: row.ship, returns: row.returns, messages: row.messages, soldOut: row.sold_out } satisfies ShopTodo,
  }));
}

/** Who has something worth an email on `day`. Ids only: Inngest keeps what a step returns. */
export async function findDailyEmails(day: string) {
  return (await readTodos()).filter(({ todo }) => worthAnEmail(todo, day)).map(({ userId }) => userId);
}

/** Emails one person what waits now: read again, since orders move. A repeat the same day sends nothing. */
export async function sendDailyEmail(userId: string, day: string, now = new Date()) {
  const [found] = await readTodos(userId);
  if (!found || !worthAnEmail(found.todo, day)) return "nothing-to-say";
  const email = dailyShopEmail({ ...found, now, website: website() });
  await sendEmail({ to: found.email, ...email, tags: { category: "seller_daily" } }, `seller-daily:${userId}:${day}`);
  return "sent";
}

/** Turns the email on or off for one member; false when they are in no shop. */
export async function setDailyEmail(userId: string, on: boolean) {
  const { rows } = await db.execute<{ user_id: string }>(sql`update shop_members set daily_email = ${on} where user_id = ${userId} returning user_id`);
  return rows.length > 0;
}
