// Server-only: a shop's orders (PLAN.md 7.2, seller orders). Any member of the shop (owner or staff)
// sees its orders and moves them: confirm after calling the buyer, reject with a reason, cancel,
// mark shipped, delivered, or refused at the door. Each move changes the status, its timestamp, the
// reserved stock and the order's history in one transaction; the same move again is a success.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import {
  checkMove,
  confirmBy,
  FINAL_STATUSES,
  isShopMove,
  needsCare,
  type LocalizedText,
  type OrderActor,
  type OrderStatus,
  type OrderTab,
  ORDER_TABS,
  refundOwed,
  RETURN_NEEDS_SHOP,
  type ReturnStatus,
  shopActions,
  type ShopActions,
  type ShopDeclineReason,
  type StockEffect,
  TAB_STATUSES,
} from "@/shared/marketplace";

import { memberShop } from "./my-products";
import { phoneRecord } from "./order-safety";
import { returnOf, type ReturnInfo } from "./returns";

export type ShopOrderSummary = {
  number: string;
  status: OrderStatus;
  placedAt: string;
  total: number;
  itemCount: number;
  contactName: string;
  city: LocalizedText;
  /** The first item's photo, or its category icon when it has none. */
  imagePath: string | null;
  icon: string | null;
  /** A placed order's deadline to confirm (ISO); null once confirmed or closed. */
  confirmBy: string | null;
  /** Its return's status, when the buyer asked for one. */
  returnStatus: ReturnStatus | null;
};

export type ShopOrderItem = {
  id: string;
  name: string;
  brand: string;
  variant: string;
  imagePath: string | null;
  icon: string | null;
  unitPrice: number;
  quantity: number;
};

export type ShopOrderEvent = { status: OrderStatus; actor: OrderActor; note: string | null; at: string };

export type ShopOrderDetail = ShopOrderSummary & {
  subtotal: number;
  deliveryFee: number;
  phone: string;
  address: string;
  /** The buyer's note for the delivery, from checkout. */
  note: string | null;
  /** Why it closed: "buyer", "timeout", or the shop's reason ("out_of_stock"…). */
  cancelReason: string | null;
  /** Orders to this number often went wrong: speak to the buyer before preparing it. Never says where or when. */
  callFirst: boolean;
  items: ShopOrderItem[];
  events: ShopOrderEvent[];
  actions: ShopActions;
  /** A return the buyer asked for, with what the shop can do about it now. */
  return: (ReturnInfo & { canAnswer: boolean; canRefund: boolean }) | null;
};

export type ShopOrders = { counts: Record<OrderTab, number>; orders: ShopOrderSummary[] };

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

type SummaryRow = {
  id: string;
  number: string;
  status: OrderStatus;
  placed_at: Date | string;
  total: number;
  item_count: number;
  contact_name: string;
  city: LocalizedText;
  image_path: string | null;
  icon: string | null;
  return_status: ReturnStatus | null;
};

/** The order has a return waiting for the shop (shared RETURN_NEEDS_SHOP). */
const needsShop = sql`exists (select 1 from return_requests r where r.order_id = o.id and r.status in (${sql.join(
  RETURN_NEEDS_SHOP.map((status) => sql`${status}`),
  sql`, `,
)}))`;

const summarySelect = sql`
  select o.id, o.number, o.status, o.created_at as placed_at, o.total, o.contact_name, ci.names as city,
    (select r.status from return_requests r where r.order_id = o.id order by r.created_at limit 1) as return_status,
    (select coalesce(sum(quantity), 0)::int from order_items where order_id = o.id) as item_count,
    first_item.image_path, first_item.icon
  from orders o
  join cities ci on ci.id = o.city_id
  left join lateral (
    select oi.snapshot->>'imagePath' as image_path, c.icon
    from order_items oi
    left join catalog_products p on p.id = oi.product_id
    left join categories c on c.id = p.category_id
    where oi.order_id = o.id order by oi.id limit 1
  ) first_item on true`;

const toSummary = (row: SummaryRow): ShopOrderSummary => ({
  number: row.number,
  status: row.status,
  placedAt: iso(row.placed_at)!,
  total: row.total,
  itemCount: row.item_count,
  contactName: row.contact_name,
  city: row.city,
  imagePath: row.image_path,
  icon: row.icon,
  confirmBy: row.status === "placed" ? confirmBy(row.placed_at) : null,
  returnStatus: row.return_status,
});

const statusList = (statuses: readonly OrderStatus[]) =>
  sql.join(
    statuses.map((status) => sql`${status}`),
    sql`, `,
  );

/** A tab's orders: by status, with orders whose return waits for the shop moved to "active". */
const tabWhere = (tab: OrderTab) =>
  tab === "active"
    ? sql`(o.status in (${statusList(TAB_STATUSES.active)}) or ${needsShop})`
    : tab === "done"
      ? sql`o.status in (${statusList(TAB_STATUSES.done)}) and not ${needsShop}`
      : sql`o.status in (${statusList(TAB_STATUSES[tab])})`;

/**
 * One tab of the shop's orders with every tab's count. New orders oldest first (the one closest to
 * its deadline on top); the others newest first. Null when the account has no shop.
 */
export async function shopOrders(userId: string, tab: OrderTab): Promise<ShopOrders | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const order = tab === "new" ? sql`o.created_at asc` : sql`coalesce(o.updated_at, o.created_at) desc`;
  const [{ rows }, { rows: countRows }] = await Promise.all([
    db.execute<SummaryRow>(sql`
      ${summarySelect}
      where o.shop_id = ${shop.id}::uuid and ${tabWhere(tab)}
      order by ${order} limit 200`),
    db.execute<{ status: OrderStatus; needs_shop: boolean; count: number }>(sql`
      select o.status, ${needsShop} as needs_shop, count(*)::int as count from orders o where o.shop_id = ${shop.id}::uuid group by 1, 2`),
  ]);
  const counts = Object.fromEntries(ORDER_TABS.map((key) => [key, 0])) as Record<OrderTab, number>;
  for (const row of countRows) {
    // A delivered order whose return waits for the shop counts as active again.
    if (row.needs_shop) counts.active += row.count;
    else for (const key of ORDER_TABS) if (TAB_STATUSES[key].includes(row.status)) counts[key] += row.count;
  }
  return { counts, orders: rows.map(toSummary) };
}

/** One of the shop's orders, by number, with the buyer's contact and its history. */
export async function shopOrderDetail(userId: string, number: string): Promise<ShopOrderDetail | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const { rows } = await db.execute<
    SummaryRow & { checkout_id: string; subtotal: number; delivery_fee: number; phone: string; address: string; note: string | null; cancel_reason: string | null }
  >(sql`
    select o.id, o.checkout_id, o.number, o.status, o.created_at as placed_at, o.total, o.subtotal, o.delivery_fee, o.contact_name, o.phone,
      ci.names as city, o.address, ch.note, o.cancel_reason
    from orders o join cities ci on ci.id = o.city_id join checkouts ch on ch.id = o.checkout_id
    where o.shop_id = ${shop.id}::uuid and o.number = ${number}`);
  const row = rows[0];
  if (!row) return null;
  const [{ rows: items }, { rows: events }] = await Promise.all([
    db.execute<{
      id: string;
      snapshot: { name: string; brand: string; variant: string; imagePath: string | null };
      unit_price: number;
      quantity: number;
      icon: string | null;
    }>(sql`
      select oi.id, oi.snapshot, oi.unit_price, oi.quantity, c.icon
      from order_items oi left join catalog_products p on p.id = oi.product_id left join categories c on c.id = p.category_id
      where oi.order_id = ${row.id}::uuid order by oi.id`),
    db.execute<{ status: OrderStatus; actor: OrderActor; note: string | null; created_at: Date | string }>(sql`
      select status, actor, note, created_at from order_events where order_id = ${row.id}::uuid order by created_at`),
  ]);
  const info = await returnOf(row.id);
  // Only while the parcel hasn't left: after that the warning helps nobody.
  const callFirst = (row.status === "placed" || row.status === "confirmed") && needsCare(await phoneRecord(row.phone, row.checkout_id));
  const orderItems: ShopOrderItem[] = items.map((item) => ({
    id: item.id,
    name: item.snapshot.name,
    brand: item.snapshot.brand,
    variant: item.snapshot.variant,
    imagePath: item.snapshot.imagePath,
    icon: item.icon,
    unitPrice: item.unit_price,
    quantity: item.quantity,
  }));
  return {
    ...toSummary({
      ...row,
      item_count: orderItems.reduce((total, item) => total + item.quantity, 0),
      image_path: orderItems[0]?.imagePath ?? null,
      icon: orderItems[0]?.icon ?? null,
    }),
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    phone: row.phone,
    address: row.address,
    note: row.note,
    cancelReason: row.cancel_reason,
    callFirst,
    items: orderItems,
    events: events.map((event) => ({ status: event.status, actor: event.actor, note: event.note, at: iso(event.created_at)! })),
    actions: shopActions(row.status),
    return: info ? { ...info, canAnswer: info.status === "requested", canRefund: refundOwed(info.status) } : null,
  };
}

export type MoveResult = { status: "moved"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed"; current: OrderStatus };

const TIMESTAMP: Partial<Record<OrderStatus, string>> = { confirmed: "confirmed_at", shipped: "shipped_at", delivered: "delivered_at" };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Writes an allowed move, inside the caller's transaction: status, timestamps, stock and history. */
export async function applyMove(tx: Tx, orderId: string, to: OrderStatus, stock: StockEffect, by: { actor: OrderActor; id: string; reason: string | null; note: string | null }) {
  const stamp = TIMESTAMP[to];
  const closes = FINAL_STATUSES.includes(to);
  await tx.execute(sql`
    update orders set status = ${to},
      ${stamp ? sql.raw(`${stamp} = now(),`) : sql``}
      ${closes ? sql`closed_at = now(),` : sql``}
      ${by.reason ? sql`cancel_reason = ${by.reason},` : sql``}
      updated_at = now()
    where id = ${orderId}::uuid`);

  const lines = sql`(select offer_variant_id, sum(quantity)::int as quantity from order_items
    where order_id = ${orderId}::uuid and offer_variant_id is not null group by offer_variant_id) items`;
  if (stock === "release") {
    await tx.execute(sql`
      update offer_variants ov set reserved = greatest(ov.reserved - items.quantity, 0)
      from ${lines} where ov.id = items.offer_variant_id`);
  } else if (stock === "deduct") {
    await tx.execute(sql`
      update offer_variants ov set stock = greatest(ov.stock - items.quantity, 0), reserved = greatest(ov.reserved - items.quantity, 0)
      from ${lines} where ov.id = items.offer_variant_id`);
  }
  await tx.execute(sql`
    insert into order_events (order_id, status, actor, actor_id, note)
    values (${orderId}::uuid, ${to}, ${by.actor}, ${by.id}, ${by.note})`);
}

/**
 * The shop moves one of its orders to `to`. A decline (rejected, cancelled) carries its reason, kept
 * on the order, and an optional note, kept in its history. Stock: a decline or a refused parcel puts
 * the reserved units back on sale; a delivery takes them out of stock for good.
 */
export async function moveShopOrder(
  userId: string,
  number: string,
  to: OrderStatus,
  decline: { reason: ShopDeclineReason | null; note: string | null },
): Promise<MoveResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "not_found" };
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; status: OrderStatus }>(sql`
      select id, status from orders where shop_id = ${shop.id}::uuid and number = ${number} for update`);
    const order = rows[0];
    if (!order) return { status: "not_found" };
    // The same move again (a retry after a lost answer).
    if (order.status === to) return { status: "moved", repeat: true };
    const move = checkMove(order.status, to, "shop");
    if (!move.allowed || !isShopMove(order.status, to)) return { status: "not_allowed", current: order.status };
    await applyMove(tx, order.id, to, move.stock, { actor: "shop", id: userId, reason: decline.reason, note: decline.note });
    return { status: "moved", repeat: false };
  });
}
