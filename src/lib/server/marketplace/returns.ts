// Server-only: returns (PLAN.md 7.2, Neem's one return policy). The buyer asks within 7 days of
// delivery (a member by account, a guest by their order link), one return per order; the shop
// accepts or refuses; a refused return, or one left unanswered for 3 days, can be disputed; an admin
// decides the dispute, and may record a warning on the shop (the enforcement record, shop_actions);
// the shop records the refund it owes. A refund puts the units back in stock, and when everything
// came back the order itself becomes `returned`. Every move is one transaction; the same move again
// is a success (a retry).

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import {
  canMoveReturn,
  canOpenDispute,
  canRequestReturn,
  checkMove,
  checkReturnRequest,
  type OrderStatus,
  refundOwed,
  type ReturnActor,
  type ReturnReason,
  type ReturnStatus,
  returnDeadline,
  wholeOrderReturned,
} from "@/shared/marketplace";

import { memberShop } from "./my-products";
import { type OrderKey, whereOf } from "./order-key";

/** A return as the buyer and the shop see it. */
export type ReturnInfo = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  details: string | null;
  items: { orderItemId: string; quantity: number }[];
  shopNote: string | null;
  adminNote: string | null;
  requestedAt: string;
  answeredAt: string | null;
  disputedAt: string | null;
  resolvedAt: string | null;
  refundedAt: string | null;
};

type ReturnRow = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  details: string | null;
  items: { orderItemId: string; quantity: number }[];
  shop_note: string | null;
  admin_note: string | null;
  requested_at: Date | string;
  answered_at: Date | string | null;
  disputed_at: Date | string | null;
  resolved_at: Date | string | null;
  refunded_at: Date | string | null;
};

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

const returnColumns = sql`r.id, r.status, r.reason, r.details, r.items, r.shop_note, r.admin_note, r.created_at as requested_at, r.answered_at, r.disputed_at, r.resolved_at, r.refunded_at`;

export const toReturnInfo = (row: ReturnRow): ReturnInfo => ({
  id: row.id,
  status: row.status,
  reason: row.reason,
  details: row.details,
  items: row.items,
  shopNote: row.shop_note,
  adminNote: row.admin_note,
  requestedAt: iso(row.requested_at)!,
  answeredAt: iso(row.answered_at),
  disputedAt: iso(row.disputed_at),
  resolvedAt: iso(row.resolved_at),
  refundedAt: iso(row.refunded_at),
});

/** The order's return, if one was asked for. */
export async function returnOf(orderId: string): Promise<ReturnInfo | null> {
  const { rows } = await db.execute<ReturnRow>(sql`select ${returnColumns} from return_requests r where r.order_id = ${orderId}::uuid order by r.created_at limit 1`);
  return rows[0] ? toReturnInfo(rows[0]) : null;
}

/** What the buyer's order page needs: whether a return can be asked for, until when, and the return. */
export async function buyerReturn(order: { id: string; status: OrderStatus; deliveredAt: Date | null }) {
  const info = await returnOf(order.id);
  const now = new Date();
  return {
    return: info,
    canReturn: !info && order.status === "delivered" && canRequestReturn(order.deliveredAt, now),
    returnUntil: order.status === "delivered" && order.deliveredAt ? returnDeadline(order.deliveredAt).toISOString() : null,
    canDispute: info ? canOpenDispute(info.status, new Date(info.requestedAt), now) : false,
  };
}

export type ReturnMoveResult =
  | { status: "moved"; number: string; repeat: boolean }
  | { status: "not_found" }
  | { status: "not_allowed"; current: ReturnStatus | null }
  | { status: "invalid"; problem: "items" | "reason" | "details" };

/** The buyer asks for a return: `{ items: [{ orderItemId, quantity }], reason, details? }`. Asking again returns the first one. */
export async function requestReturn(key: OrderKey, body: unknown): Promise<ReturnMoveResult> {
  const where = await whereOf(key);
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ id: string; number: string; status: OrderStatus; delivered_at: Date | string | null }>(sql`
      select o.id, o.number, o.status, o.delivered_at from orders o where ${where} for update`);
    const order = rows[0];
    if (!order) return { status: "not_found" };
    const { rows: existing } = await tx.execute<{ status: ReturnStatus }>(sql`select status from return_requests where order_id = ${order.id}::uuid limit 1`);
    if (existing[0]) return { status: "moved", number: order.number, repeat: true };
    if (order.status !== "delivered" || !canRequestReturn(order.delivered_at === null ? null : new Date(order.delivered_at), new Date())) {
      return { status: "not_allowed", current: null };
    }
    const { rows: lines } = await tx.execute<{ id: string; quantity: number }>(sql`select id, quantity from order_items where order_id = ${order.id}::uuid`);
    const check = checkReturnRequest(body, lines);
    if (!check.ok) return { status: "invalid", problem: check.problem };
    await tx.execute(sql`
      insert into return_requests (order_id, items, reason, details)
      values (${order.id}::uuid, ${JSON.stringify(check.request.items)}::jsonb, ${check.request.reason}, ${check.request.details})`);
    return { status: "moved", number: order.number, repeat: false };
  });
}

type Locked = { returnId: string; status: ReturnStatus; requestedAt: Date; orderId: string; number: string; orderStatus: OrderStatus; shopId: string; items: ReturnInfo["items"] };

/** Moves a locked return to `to` by `actor`, stamping its time; `set` adds columns. */
async function moveReturn(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  locked: Locked,
  to: ReturnStatus,
  actor: ReturnActor,
  set: ReturnType<typeof sql>,
): Promise<ReturnMoveResult> {
  if (locked.status === to) return { status: "moved", number: locked.number, repeat: true };
  if (!canMoveReturn(locked.status, to, actor)) return { status: "not_allowed", current: locked.status };
  if (to === "disputed" && !canOpenDispute(locked.status, locked.requestedAt, new Date())) return { status: "not_allowed", current: locked.status };
  await tx.execute(sql`update return_requests set status = ${to}, ${set} where id = ${locked.returnId}::uuid`);
  return { status: "moved", number: locked.number, repeat: false };
}

const lockedSelect = sql`
  select r.id as return_id, r.status, r.created_at as requested_at, r.items, o.id as order_id, o.number, o.status as order_status, o.shop_id
  from return_requests r join orders o on o.id = r.order_id`;

type LockedRow = { return_id: string; status: ReturnStatus; requested_at: Date | string; items: ReturnInfo["items"]; order_id: string; number: string; order_status: OrderStatus; shop_id: string };

const toLocked = (row: LockedRow): Locked => ({
  returnId: row.return_id,
  status: row.status,
  requestedAt: new Date(row.requested_at),
  orderId: row.order_id,
  number: row.number,
  orderStatus: row.order_status,
  shopId: row.shop_id,
  items: row.items,
});

/** The buyer escalates their return to a dispute (refused, or unanswered for 3 days). */
export async function disputeReturn(key: OrderKey): Promise<ReturnMoveResult> {
  const where = await whereOf(key);
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<LockedRow>(sql`${lockedSelect} where ${where} for update of r`);
    if (!rows[0]) return { status: "not_found" };
    return moveReturn(tx, toLocked(rows[0]), "disputed", "buyer", sql`disputed_at = now()`);
  });
}

/** The shop accepts or refuses a return on one of its orders (a refusal carries its note). */
export async function answerReturn(userId: string, number: string, to: "accepted" | "refused", note: string | null): Promise<ReturnMoveResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "not_found" };
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<LockedRow>(sql`${lockedSelect} where o.shop_id = ${shop.id}::uuid and o.number = ${number} for update of r`);
    if (!rows[0]) return { status: "not_found" };
    return moveReturn(tx, toLocked(rows[0]), to, "shop", sql`answered_at = now(), shop_note = ${note}`);
  });
}

/**
 * The shop records the refund (or replacement) it owes: the units go back in stock, and when the
 * whole order came back the order becomes `returned` (closed, with an event in its history).
 */
export async function markRefunded(userId: string, number: string): Promise<ReturnMoveResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "not_found" };
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<LockedRow>(sql`${lockedSelect} where o.shop_id = ${shop.id}::uuid and o.number = ${number} for update of r`);
    if (!rows[0]) return { status: "not_found" };
    const locked = toLocked(rows[0]);
    if (locked.status !== "refunded" && !refundOwed(locked.status)) return { status: "not_allowed", current: locked.status };
    const result = await moveReturn(tx, locked, "refunded", "shop", sql`refunded_at = now()`);
    if (result.status !== "moved" || result.repeat) return result;

    const { rows: lines } = await tx.execute<{ id: string; quantity: number; offer_variant_id: string | null }>(sql`
      select id, quantity, offer_variant_id from order_items where order_id = ${locked.orderId}::uuid`);
    for (const item of locked.items) {
      const line = lines.find((candidate) => candidate.id === item.orderItemId);
      if (!line?.offer_variant_id) continue;
      await tx.execute(sql`update offer_variants set stock = stock + ${item.quantity} where id = ${line.offer_variant_id}::uuid`);
    }
    if (wholeOrderReturned(lines, locked.items) && checkMove(locked.orderStatus, "returned", "shop").allowed) {
      await tx.execute(sql`update orders set status = 'returned', closed_at = coalesce(closed_at, now()), updated_at = now() where id = ${locked.orderId}::uuid`);
      await tx.execute(sql`
        insert into order_events (order_id, status, actor, actor_id, note) values (${locked.orderId}::uuid, 'returned', 'shop', ${userId}, null)`);
    }
    return result;
  });
}

/**
 * An admin decides a dispute for the buyer or the shop, with a note. `warn` records a warning on
 * the shop (buyer wins only), linked to this return: the start of the enforcement record.
 */
export async function resolveReturn(adminId: string, returnId: string, winner: "buyer" | "shop", note: string, warn: boolean): Promise<ReturnMoveResult> {
  const result = await db.transaction(async (tx): Promise<ReturnMoveResult> => {
    const { rows } = await tx.execute<LockedRow>(sql`${lockedSelect} where r.id = ${returnId}::uuid for update of r`);
    if (!rows[0]) return { status: "not_found" };
    const locked = toLocked(rows[0]);
    const to: ReturnStatus = winner === "buyer" ? "resolved_buyer" : "resolved_shop";
    const result = await moveReturn(tx, locked, to, "admin", sql`resolved_at = now(), admin_note = ${note}, decided_by = ${adminId}`);
    if (result.status === "moved" && !result.repeat && warn && winner === "buyer") {
      await tx.execute(sql`
        insert into shop_actions (shop_id, kind, reason, admin_id, return_request_id)
        values (${locked.shopId}::uuid, 'warning', ${note}, ${adminId}, ${locked.returnId}::uuid)`);
    }
    return result;
  });
  if (result.status === "moved" && !result.repeat) {
    await logAdminAction(adminId, `return.resolve_${winner}`, { type: "return_request", id: returnId }, { note, warn: warn && winner === "buyer" });
  }
  return result;
}

export type DisputeSummary = {
  id: string;
  number: string;
  shop: { slug: string; name: string };
  reason: ReturnReason;
  details: string | null;
  shopNote: string | null;
  requestedAt: string;
  disputedAt: string | null;
  /** Earlier warnings on this shop. */
  warnings: number;
  /** What the buyer sends back, and the order's total. */
  items: { name: string; brand: string; variant: string; quantity: number; unitPrice: number }[];
  total: number;
  deliveredAt: string | null;
};

/** Open disputes for the admin, oldest first. */
export async function openDisputes(): Promise<DisputeSummary[]> {
  const { rows } = await db.execute<{
    id: string;
    number: string;
    shop_slug: string;
    shop_name: string;
    reason: ReturnReason;
    details: string | null;
    shop_note: string | null;
    requested_at: Date | string;
    disputed_at: Date | string | null;
    warnings: number;
    items: DisputeSummary["items"] | null;
    total: number;
    delivered_at: Date | string | null;
  }>(sql`
    select r.id, o.number, s.slug as shop_slug, s.name as shop_name, r.reason, r.details, r.shop_note, r.created_at as requested_at, r.disputed_at,
      (select count(*)::int from shop_actions a where a.shop_id = s.id and a.kind = 'warning') as warnings,
      o.total, o.delivered_at,
      (select json_agg(json_build_object('name', oi.snapshot->>'name', 'brand', oi.snapshot->>'brand', 'variant', oi.snapshot->>'variant',
          'quantity', (ri->>'quantity')::int, 'unitPrice', oi.unit_price))
        from jsonb_array_elements(r.items) ri join order_items oi on oi.id = (ri->>'orderItemId')::uuid) as items
    from return_requests r join orders o on o.id = r.order_id join shops s on s.id = o.shop_id
    where r.status = 'disputed' order by r.disputed_at asc nulls first limit 100`);
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    shop: { slug: row.shop_slug, name: row.shop_name },
    reason: row.reason,
    details: row.details,
    shopNote: row.shop_note,
    requestedAt: iso(row.requested_at)!,
    disputedAt: iso(row.disputed_at),
    warnings: row.warnings,
    items: row.items ?? [],
    total: row.total,
    deliveredAt: iso(row.delivered_at),
  }));
}
