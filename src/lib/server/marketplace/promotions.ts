// Server-only: a shop's promotions (PLAN.md 7.6). Any member of the shop makes and ends them, as they
// set its prices. A product is in one at a time, running or planned. The prices themselves are worked
// out by the database (the view offer_variants_now), so nothing has to start or end a promotion.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import { moroccoDay, type Promotion, type PromotionForm, type PromotionProduct, promotionState, SALES_TIME_ZONE, type ShopPromotions } from "@/shared/marketplace";

import type { AdminResult } from "./admin-data";
import { memberShop } from "./my-products";
import { firstDay, lastDay } from "./promotion-sql";

/** Ended ones shown, latest first. */
const ENDED_MAX = 20;
const midnight = (day: string) => sql`(${day}::date::timestamp at time zone ${SALES_TIME_ZONE})`;

/** Running, then coming, then the latest ended; null without a shop. */
export async function shopPromotions(userId: string): Promise<ShopPromotions | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const { rows } = await db.execute<{ id: string; percent: number; from: string; to: string; stopped: boolean; products: PromotionProduct[] | null }>(sql`
    select pr.id, pr.percent, ${firstDay} as "from", ${lastDay} as "to", pr.stopped_at is not null as stopped,
      (select json_agg(json_build_object('slug', p.slug, 'name', p.name, 'brand', b.name, 'imagePath', p.images->0->>'path', 'icon', c.icon) order by b.name, p.name)
        from promotion_offers po join offers o on o.id = po.offer_id join catalog_products p on p.id = o.product_id
        join brands b on b.id = p.brand_id join categories c on c.id = p.category_id
        where po.promotion_id = pr.id) as products
    from promotions pr
    where pr.shop_id = ${shop.id}::uuid and ((pr.stopped_at is null and pr.ends_at > now())
      or pr.id in (select id from promotions where shop_id = ${shop.id}::uuid and (stopped_at is not null or ends_at <= now()) order by coalesce(stopped_at, ends_at) desc limit ${ENDED_MAX}))
    order by coalesce(pr.stopped_at, pr.ends_at) desc`);
  const today = moroccoDay(new Date());
  const all = rows.map((row): Promotion => ({ ...row, products: row.products ?? [], state: promotionState(row, today) }));
  const of = (state: Promotion["state"]) => all.filter((promotion) => promotion.state === state);
  return { today, promotions: [...of("running").reverse(), ...of("coming").sort((a, b) => a.from.localeCompare(b.from)), ...of("ended")] };
}

export type CreatePromotionResult = { status: "saved" } | { status: "no_shop" | "suspended" | "not_found" } | { status: "taken"; products: string[] };

/** Starts (or plans) a promotion on products the shop sells. The same `id` again changes nothing. */
export async function createPromotion(userId: string, id: string, { products, percent, from, to }: PromotionForm): Promise<CreatePromotionResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "no_shop" };
  if (shop.status === "suspended") return { status: "suspended" };
  return db.transaction(async (tx): Promise<CreatePromotionResult> => {
    // One at a time per shop, so two people can't put a product in two promotions.
    await tx.execute(sql`select 1 from shops where id = ${shop.id}::uuid for update`);
    const before = await tx.execute<{ shop_id: string }>(sql`select shop_id from promotions where id = ${id}::uuid`);
    if (before.rows[0]) return { status: before.rows[0].shop_id === shop.id ? "saved" : "not_found" };
    const slugs = [...new Set(products)];
    const { rows } = await tx.execute<{ offer_id: string; slug: string; taken: boolean }>(sql`
      select o.id as offer_id, p.slug, exists (
        select 1 from promotion_offers po join promotions pr on pr.id = po.promotion_id
        where po.offer_id = o.id and pr.stopped_at is null and pr.ends_at > now()) as taken
      from offers o join catalog_products p on p.id = o.product_id
      where o.shop_id = ${shop.id}::uuid and o.status <> 'hidden' and p.status = 'published'
        and p.slug in (select jsonb_array_elements_text(${JSON.stringify(slugs)}::jsonb))`);
    if (rows.length !== slugs.length) return { status: "not_found" };
    const taken = rows.filter((row) => row.taken).map((row) => row.slug);
    if (taken.length > 0) return { status: "taken", products: taken };
    await tx.execute(sql`
      insert into promotions (id, shop_id, percent, starts_at, ends_at)
      values (${id}::uuid, ${shop.id}::uuid, ${percent}, ${midnight(from)}, ${midnight(to)} + interval '1 day')`);
    await tx.execute(sql`
      insert into promotion_offers (promotion_id, offer_id)
      select ${id}::uuid, value::uuid from jsonb_array_elements_text(${JSON.stringify(rows.map((row) => row.offer_id))}::jsonb)`);
    return { status: "saved" };
  });
}

/** Ends a running promotion now, or cancels a planned one. Prices go back at once. False when it isn't the shop's. */
export async function stopPromotion(userId: string, id: string): Promise<boolean> {
  const shop = await memberShop(userId);
  if (!shop) return false;
  const { rows } = await db.execute(sql`
    update promotions set stopped_at = case when ends_at > now() then coalesce(stopped_at, now()) else stopped_at end
    where id = ${id}::uuid and shop_id = ${shop.id}::uuid returning id`);
  return rows.length > 0;
}

/** An admin takes one offer out of its promotion: its usual price is back at once. */
export async function removeFromPromotion(adminId: string, offerId: string, reason: string): Promise<AdminResult> {
  const { rows } = await db.execute<{ promotion_id: string }>(sql`
    delete from promotion_offers po using promotions pr
    where po.offer_id = ${offerId}::uuid and pr.id = po.promotion_id and pr.stopped_at is null and pr.ends_at > now()
    returning po.promotion_id`);
  if (rows.length === 0) return { status: "done", repeat: true };
  await logAdminAction(adminId, "offer.promotion_off", { type: "offer", id: offerId }, { reason });
  return { status: "done", repeat: false };
}
