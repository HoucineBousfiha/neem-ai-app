// Server-only: a cart priced from the database (PLAN.md 7.2). The app sends only which offer
// variants and how many; prices, stock, what can still be bought and each shop's delivery fee to the
// buyer's city are read here every time, then split into one group per shop by the shared rules.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ProductImage } from "@/db/schema";
import {
  type CartLine,
  type DeliveryZone,
  MAX_QUANTITY_PER_LINE,
  type PricedLine,
  quoteDelivery,
  splitCart,
} from "@/shared/marketplace";

export { MAX_CART_LINES, parseCartLines } from "@/shared/marketplace";

export type CartLineProblem = "unavailable" | "out_of_stock" | "not_enough_stock" | null;

export type CartViewLine = {
  offerVariantId: string;
  quantity: number;
  product: { slug: string; name: string; brand: string; icon: string | null; imagePath: string | null };
  variantLabel: string;
  unitPrice: number;
  compareAtPrice: number | null;
  /** Units the shop can still sell (never more than MAX_QUANTITY_PER_LINE, which is all a line can hold). */
  available: number;
  problem: CartLineProblem;
};

export type CartViewShop = {
  shop: { slug: string; name: string; logoPath: string | null; verified: boolean };
  lines: CartViewLine[];
  subtotal: number;
  /** Delivery to the buyer's city for this shop's subtotal; `delivers: false` when it doesn't go there. */
  delivery:
    | { delivers: true; fee: number; free: boolean; etaDays: number | null; freeOver: number | null; baseFee: number }
    | { delivers: false };
  total: number;
};

export type CartView = {
  shops: CartViewShop[];
  /** Lines that point at nothing any more (an offer deleted): the app drops them. */
  gone: string[];
  itemCount: number;
  subtotal: number;
  deliveryTotal: number;
  grandTotal: number;
  /** Something to order and nothing in the way. */
  orderable: boolean;
};

type Row = {
  offer_variant_id: string;
  price: number;
  compare_at_price: number | null;
  available: number;
  purchasable: boolean;
  variant_label: string;
  product_slug: string;
  product_name: string;
  brand: string;
  icon: string | null;
  images: ProductImage[];
  shop_id: string;
  shop_slug: string;
  shop_name: string;
  shop_logo: string | null;
  verified: boolean;
};

export async function priceCart(lines: readonly CartLine[], cityId: string): Promise<CartView> {
  if (lines.length === 0) return { shops: [], gone: [], itemCount: 0, subtotal: 0, deliveryTotal: 0, grandTotal: 0, orderable: false };

  const ids = lines.map((line) => line.offerVariantId);
  const { rows } = await db.execute<Row>(sql`
    select ov.id as offer_variant_id, ov.price, ov.compare_at_price, greatest(ov.stock - ov.reserved, 0)::int as available,
      (ov.active and pv.active and o.status = 'live' and p.status = 'published' and s.status = 'approved' and s.listings_hidden_at is null) as purchasable,
      pv.label as variant_label, p.slug as product_slug, p.name as product_name, b.name as brand, c.icon, p.images,
      s.id as shop_id, s.slug as shop_slug, s.name as shop_name, s.logo_path as shop_logo, s.verified_at is not null as verified
    from offer_variants ov
    join offers o on o.id = ov.offer_id
    join product_variants pv on pv.id = ov.variant_id
    join catalog_products p on p.id = o.product_id
    join brands b on b.id = p.brand_id
    join categories c on c.id = p.category_id
    join shops s on s.id = o.shop_id
    where ov.id in (${sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})`);
  const byId = new Map(rows.map((row) => [row.offer_variant_id, row]));
  const found = lines.filter((line) => byId.has(line.offerVariantId));
  const gone = lines.filter((line) => !byId.has(line.offerVariantId)).map((line) => line.offerVariantId);

  const shopIds = [...new Set(found.map((line) => byId.get(line.offerVariantId)!.shop_id))];
  const { rows: zoneRows } =
    shopIds.length > 0
      ? await db.execute<{ shop_id: string; city_id: string; fee: number; free_over: number | null; eta_days: number | null }>(sql`
          select shop_id, city_id, fee, free_over, eta_days from shop_delivery_zones
          where shop_id in (${sql.join(
            shopIds.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})`)
      : { rows: [] };
  const zonesOf = (shopId: string): DeliveryZone[] =>
    zoneRows.filter((zone) => zone.shop_id === shopId).map((zone) => ({ cityId: zone.city_id, fee: zone.fee, freeOver: zone.free_over, etaDays: zone.eta_days }));

  const priced: PricedLine[] = found.map((line) => {
    const row = byId.get(line.offerVariantId)!;
    return { offerVariantId: line.offerVariantId, shopId: row.shop_id, quantity: line.quantity, unitPrice: row.price, available: row.available, purchasable: row.purchasable };
  });
  const split = splitCart(
    priced,
    shopIds.map((shopId) => ({ shopId, zones: zonesOf(shopId) })),
    cityId,
  );
  const problemOf = (offerVariantId: string): CartLineProblem => {
    const problem = split.lineProblems.find((entry) => entry.offerVariantId === offerVariantId)?.problem;
    // Quantities were checked when the request was read, so "invalid_quantity" can't occur here.
    return problem === undefined || problem === "invalid_quantity" ? null : problem;
  };

  const shops: CartViewShop[] = split.orders.map((order) => {
    const first = byId.get(order.lines[0]!.offerVariantId)!;
    const zone = zonesOf(order.shopId).find((entry) => entry.cityId === cityId);
    const quote = quoteDelivery(zonesOf(order.shopId), cityId, order.subtotal);
    return {
      shop: { slug: first.shop_slug, name: first.shop_name, logoPath: first.shop_logo, verified: first.verified },
      lines: order.lines.map((line) => {
        const row = byId.get(line.offerVariantId)!;
        const problem = problemOf(line.offerVariantId);
        return {
          offerVariantId: line.offerVariantId,
          quantity: line.quantity,
          product: { slug: row.product_slug, name: row.product_name, brand: row.brand, icon: row.icon, imagePath: row.images[0]?.path ?? null },
          variantLabel: row.variant_label,
          unitPrice: row.price,
          compareAtPrice: row.compare_at_price !== null && row.compare_at_price > row.price ? row.compare_at_price : null,
          available: Math.min(row.available, MAX_QUANTITY_PER_LINE),
          problem,
        };
      }),
      subtotal: order.subtotal,
      delivery:
        quote.delivers && zone
          ? { delivers: true, fee: quote.fee, free: quote.free, etaDays: quote.etaDays, freeOver: zone.freeOver, baseFee: zone.fee }
          : { delivers: false },
      total: order.total,
    };
  });

  return {
    shops,
    gone,
    itemCount: found.reduce((total, line) => total + line.quantity, 0),
    subtotal: split.orders.reduce((total, order) => total + order.subtotal, 0),
    deliveryTotal: split.orders.reduce((total, order) => total + order.deliveryFee, 0),
    grandTotal: split.grandTotal,
    orderable: split.orderable,
  };
}

/** A signed-in buyer's saved cart, oldest line first. */
export async function accountCart(userId: string): Promise<CartLine[]> {
  const { rows } = await db.execute<{ offer_variant_id: string; quantity: number }>(sql`
    select offer_variant_id, quantity from cart_items where user_id = ${userId} order by created_at, offer_variant_id`);
  return rows.map((row) => ({ offerVariantId: row.offer_variant_id, quantity: row.quantity }));
}

/**
 * Replaces a signed-in buyer's saved cart with `lines` (the device sends the whole cart). Lines whose
 * offer variant no longer exists are skipped. One statement: the upsert and the delete touch
 * different rows, so a concurrent read never sees a half-written cart.
 */
export async function saveAccountCart(userId: string, lines: readonly CartLine[]) {
  if (lines.length === 0) {
    await db.execute(sql`delete from cart_items where user_id = ${userId}`);
    return;
  }
  const incoming = sql.join(
    lines.map((line, index) => sql`(${line.offerVariantId}::uuid, ${line.quantity}::smallint, ${index}::int)`),
    sql`, `,
  );
  await db.execute(sql`
    with incoming(id, quantity, position) as (values ${incoming}),
    saved as (
      insert into cart_items (user_id, offer_variant_id, quantity, created_at)
      select ${userId}, ov.id, incoming.quantity, now() + make_interval(secs => incoming.position / 1000.0)
      from incoming join offer_variants ov on ov.id = incoming.id
      on conflict (user_id, offer_variant_id) do update set quantity = excluded.quantity
    )
    delete from cart_items where user_id = ${userId} and offer_variant_id not in (select id from incoming)`);
}
