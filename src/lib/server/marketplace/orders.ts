// Server-only: a buyer's orders (PLAN.md 7.2). Signed-in buyers reach theirs by account; guests by
// the private tokens their device kept from checkout (only hashes are stored). Cancelling before the
// order ships releases its reserved stock, in one transaction with the status change.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { hashOrderToken } from "@/lib/server/public-access";

import { type OrderKey, whereOf } from "./order-key";
import { buyerReturn, type ReturnInfo } from "./returns";
import { buyerCanCancel, canReview, checkMove, type LocalizedText, type OrderStatus } from "@/shared/marketplace";

export type OrderSummary = {
  /** How the app opens it again: the order number for a member, the token for a guest. */
  ref: string;
  number: string;
  status: OrderStatus;
  placedAt: string;
  total: number;
  itemCount: number;
  shop: { slug: string; name: string; logoPath: string | null };
  /** The first item's photo, or its category icon when it has none. */
  imagePath: string | null;
  icon: string | null;
};

export type OrderItem = {
  id: string;
  /** False when the product left the catalog (nothing to review). */
  reviewable: boolean;
  /** The buyer's review of this product, once written. */
  review: { rating: number; text: string | null } | null;
  name: string;
  brand: string;
  variant: string;
  imagePath: string | null;
  icon: string | null;
  productSlug: string | null;
  unitPrice: number;
  quantity: number;
};

export type OrderDetail = OrderSummary & {
  subtotal: number;
  deliveryFee: number;
  contactName: string;
  phone: string;
  city: LocalizedText;
  address: string;
  cancelReason: string | null;
  shop: OrderSummary["shop"] & { phone: string | null; whatsapp: string | null };
  items: OrderItem[];
  /** When each step happened (null: not yet). */
  times: { placed: string; confirmed: string | null; shipped: string | null; delivered: string | null; closed: string | null };
  canCancel: boolean;
  /** Delivered and still within the review window. */
  canReview: boolean;
  /** The buyer's rating of the shop for this order, once reviewed. */
  shopRating: number | null;
  /** The order's return, once asked for (one per order). */
  return: ReturnInfo | null;
  /** Delivered, within the 7-day window, and no return asked for yet. */
  canReturn: boolean;
  /** When the return window closes (delivered orders). */
  returnUntil: string | null;
  /** The return can be taken to Neem (refused, or unanswered for 3 days). */
  canDispute: boolean;
};

type SummaryRow = {
  id: string;
  number: string;
  status: OrderStatus;
  placed_at: Date | string;
  total: number;
  item_count: number;
  shop_slug: string;
  shop_name: string;
  shop_logo: string | null;
  image_path: string | null;
  icon: string | null;
};

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

const summarySelect = sql`
  select o.id, o.number, o.status, o.created_at as placed_at, o.total, o.guest_token_hash,
    (select coalesce(sum(quantity), 0)::int from order_items where order_id = o.id) as item_count,
    s.slug as shop_slug, s.name as shop_name, s.logo_path as shop_logo,
    first_item.image_path, first_item.icon
  from orders o
  join shops s on s.id = o.shop_id
  left join lateral (
    select oi.snapshot->>'imagePath' as image_path, c.icon
    from order_items oi
    left join catalog_products p on p.id = oi.product_id
    left join categories c on c.id = p.category_id
    where oi.order_id = o.id order by oi.id limit 1
  ) first_item on true`;

const toSummary = (row: SummaryRow, ref: string): OrderSummary => ({
  ref,
  number: row.number,
  status: row.status,
  placedAt: iso(row.placed_at)!,
  total: row.total,
  itemCount: row.item_count,
  shop: { slug: row.shop_slug, name: row.shop_name, logoPath: row.shop_logo },
  imagePath: row.image_path,
  icon: row.icon,
});

/** A member's orders, newest first. */
export async function memberOrders(userId: string): Promise<OrderSummary[]> {
  const { rows } = await db.execute<SummaryRow>(sql`${summarySelect} where o.user_id = ${userId} order by o.created_at desc limit 100`);
  return rows.map((row) => toSummary(row, row.number));
}

/** The orders a guest's tokens open, newest first. Unknown tokens are left out. */
export async function guestOrders(tokens: readonly string[]): Promise<OrderSummary[]> {
  if (tokens.length === 0) return [];
  const hashes = await Promise.all(tokens.map(async (token) => [await hashOrderToken(token), token] as const));
  const tokenOf = new Map(hashes);
  const { rows } = await db.execute<SummaryRow & { guest_token_hash: string }>(sql`
    ${summarySelect}
    where o.guest_token_hash in (${sql.join(
      hashes.map(([hash]) => sql`${hash}`),
      sql`, `,
    )})
    order by o.created_at desc`);
  return rows.map((row) => toSummary(row, tokenOf.get(row.guest_token_hash)!));
}

export { type OrderKey, whereOf } from "./order-key";

export async function orderDetail(key: OrderKey): Promise<OrderDetail | null> {
  const where = await whereOf(key);
  const { rows } = await db.execute<
    SummaryRow & {
      subtotal: number;
      delivery_fee: number;
      contact_name: string;
      phone: string;
      city: LocalizedText;
      address: string;
      cancel_reason: string | null;
      shop_phone: string | null;
      shop_whatsapp: string | null;
      confirmed_at: Date | string | null;
      shipped_at: Date | string | null;
      delivered_at: Date | string | null;
      closed_at: Date | string | null;
    }
  >(sql`
    select o.id, o.number, o.status, o.created_at as placed_at, o.total, o.subtotal, o.delivery_fee, o.contact_name, o.phone,
      ci.names as city, o.address, o.cancel_reason, o.confirmed_at, o.shipped_at, o.delivered_at, o.closed_at,
      s.slug as shop_slug, s.name as shop_name, s.logo_path as shop_logo, s.phone as shop_phone, s.whatsapp as shop_whatsapp
    from orders o join shops s on s.id = o.shop_id join cities ci on ci.id = o.city_id
    where ${where}`);
  const row = rows[0];
  if (!row) return null;
  const { rows: items } = await db.execute<{
    id: string;
    product_id: string | null;
    product_rating: number | null;
    shop_rating: number | null;
    review_text: string | null;
    snapshot: { name: string; brand: string; variant: string; imagePath: string | null };
    unit_price: number;
    quantity: number;
    product_slug: string | null;
    icon: string | null;
  }>(sql`
    select oi.id, oi.product_id, r.product_rating, r.shop_rating, r.text as review_text,
      oi.snapshot, oi.unit_price, oi.quantity, p.slug as product_slug, c.icon
    from order_items oi left join catalog_products p on p.id = oi.product_id left join categories c on c.id = p.category_id
    left join reviews r on r.order_item_id = oi.id
    where oi.order_id = ${row.id}::uuid order by oi.id`);
  const orderItems: OrderItem[] = items.map((item) => ({
    id: item.id,
    reviewable: item.product_id !== null,
    review: item.product_rating === null ? null : { rating: item.product_rating, text: item.review_text },
    name: item.snapshot.name,
    brand: item.snapshot.brand,
    variant: item.snapshot.variant,
    imagePath: item.snapshot.imagePath,
    icon: item.icon,
    productSlug: item.product_slug,
    unitPrice: item.unit_price,
    quantity: item.quantity,
  }));
  const returns = await buyerReturn({ id: row.id, status: row.status, deliveredAt: row.delivered_at === null ? null : new Date(row.delivered_at) });
  return {
    ...returns,
    ref: "token" in key ? key.token : row.number,
    number: row.number,
    status: row.status,
    placedAt: iso(row.placed_at)!,
    total: row.total,
    itemCount: orderItems.reduce((total, item) => total + item.quantity, 0),
    shop: { slug: row.shop_slug, name: row.shop_name, logoPath: row.shop_logo, phone: row.shop_phone, whatsapp: row.shop_whatsapp },
    imagePath: orderItems[0]?.imagePath ?? null,
    icon: orderItems[0]?.icon ?? null,
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    contactName: row.contact_name,
    phone: row.phone,
    city: row.city,
    address: row.address,
    cancelReason: row.cancel_reason,
    items: orderItems,
    times: {
      placed: iso(row.placed_at)!,
      confirmed: iso(row.confirmed_at),
      shipped: iso(row.shipped_at),
      delivered: iso(row.delivered_at),
      closed: iso(row.closed_at),
    },
    canCancel: buyerCanCancel(row.status),
    canReview: orderItems.some((item) => item.reviewable) && canReview(row.status, row.delivered_at === null ? null : new Date(row.delivered_at), new Date()),
    shopRating: items.find((item) => item.shop_rating !== null)?.shop_rating ?? null,
  };
}

export type CancelResult = { status: "cancelled"; number: string; repeat: boolean } | { status: "not_found" } | { status: "too_late"; current: OrderStatus };

/**
 * The buyer cancels before the order ships: status, timestamps, an event, and its reserved stock
 * back on sale, all at once. Cancelling an order that is already cancelled succeeds (a retry).
 */
export async function cancelOrder(key: OrderKey, actorId: string | null): Promise<CancelResult> {
  const where = await whereOf(key);
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; number: string; status: OrderStatus }>(sql`select o.id, o.number, o.status from orders o where ${where} for update`);
    const order = rows[0];
    if (!order) return { status: "not_found" };
    if (order.status === "cancelled") return { status: "cancelled", number: order.number, repeat: true };
    const move = checkMove(order.status, "cancelled", "buyer");
    if (!move.allowed) return { status: "too_late", current: order.status };
    await tx.execute(sql`
      update orders set status = 'cancelled', cancel_reason = 'buyer', closed_at = now(), updated_at = now() where id = ${order.id}::uuid`);
    if (move.stock === "release") {
      await tx.execute(sql`
        update offer_variants ov set reserved = greatest(ov.reserved - items.quantity, 0)
        from (select offer_variant_id, sum(quantity)::int as quantity from order_items
              where order_id = ${order.id}::uuid and offer_variant_id is not null group by offer_variant_id) items
        where ov.id = items.offer_variant_id`);
    }
    await tx.execute(sql`
      insert into order_events (order_id, status, actor, actor_id) values (${order.id}::uuid, 'cancelled', 'buyer', ${actorId})`);
    return { status: "cancelled", number: order.number, repeat: false };
  });
}
