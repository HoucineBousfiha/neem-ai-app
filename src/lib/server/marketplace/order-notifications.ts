// Server-only: tells people about orders (PLAN.md 7.2, seller orders and order jobs). A shop's
// members (owner and staff) hear about a new order and about an order that closed without them; a
// signed-in buyer hears where their order is. Each gets it in the app's notification inbox and as a
// push on each device that allows notifications. Run from Inngest steps; safe to repeat (the inbox
// keeps one per order, update and person, and a retried step only resends pushes). Guests have no
// account to reach: they follow their order by its link.

import { inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { pushDevices } from "@/db/schema";
import type { FcmMessage } from "@/lib/server/fcm";
import { fcmConfigured, sendFcm } from "@/lib/server/fcm";
import { recordNotification } from "@/lib/server/notifications";
import { forgetDevice } from "@/lib/server/reminders";
import { orderUpdateMessage, shopOrderClosedMessage, shopOrderMessage } from "@/lib/server/shop-order-message";
import { buyerUpdateOf, type OrderActor, type OrderStatus, returnUpdatesOf, type ReturnStatus, shopUpdateOf } from "@/shared/marketplace";

type Device = typeof pushDevices.$inferSelect;

/** One push per (person, message) to each of their devices; forgets devices FCM no longer knows. */
export async function pushTo(targets: { userId: string; message: (device: Device) => FcmMessage }[]) {
  if (!fcmConfigured || targets.length === 0) return 0;
  const devices = await db
    .select()
    .from(pushDevices)
    .where(inArray(pushDevices.userId, [...new Set(targets.map((target) => target.userId))]));
  let sent = 0;
  for (const target of targets) {
    for (const device of devices.filter((candidate) => candidate.userId === target.userId)) {
      try {
        const result = await sendFcm(target.message(device));
        if (result === "unregistered") await forgetDevice(device.id);
        else sent++;
      } catch (err) {
        console.error("Order push failed:", err instanceof Error ? err.message : err);
      }
    }
  }
  return sent;
}

const listOf = (numbers: readonly string[]) =>
  sql.join(
    numbers.map((number) => sql`${number}`),
    sql`, `,
  );

export async function notifyNewOrders(numbers: readonly string[]) {
  if (numbers.length === 0) return { orders: 0, sent: 0 };
  const { rows } = await db.execute<{ number: string; total: number; user_id: string }>(sql`
    select o.number, o.total, m.user_id
    from orders o join shop_members m on m.shop_id = o.shop_id
    where o.number in (${listOf(numbers)}) and o.status = 'placed'`);

  for (const row of rows) {
    await recordNotification(row.user_id, `shop-order:${row.number}`, { kind: "shop_order", orderNumber: row.number, total: row.total });
  }
  const sent = await pushTo(rows.map((row) => ({ userId: row.user_id, message: (device) => shopOrderMessage(device, { number: row.number, total: row.total }) })));
  return { orders: rows.length, sent };
}

/**
 * An order moved to `status` by `actor`: the buyer hears about the shop's and the system's moves,
 * the shop about the buyer's cancel and the 48-hour timeout. Skipped when the order has moved on
 * since (the later move sends its own).
 */
export async function notifyOrderMoved(number: string, status: OrderStatus, actor: OrderActor) {
  const { rows } = await db.execute<{ status: OrderStatus; cancel_reason: string | null; user_id: string | null; total: number; shop_id: string; shop_name: string }>(sql`
    select o.status, o.cancel_reason, o.user_id, o.total, o.shop_id, s.name as shop_name
    from orders o join shops s on s.id = o.shop_id where o.number = ${number}`);
  const order = rows[0];
  if (!order || order.status !== status) return { buyer: false, shop: 0, sent: 0 };

  const buyerUpdate = buyerUpdateOf(status, actor, order.cancel_reason);
  const shopUpdate = shopUpdateOf(status, actor, order.cancel_reason);
  const targets: Parameters<typeof pushTo>[0] = [];

  if (buyerUpdate && order.user_id) {
    const update = { number, update: buyerUpdate, shopName: order.shop_name, total: order.total };
    await recordNotification(order.user_id, `order:${number}:${buyerUpdate}`, {
      kind: "order_update",
      orderNumber: number,
      update: buyerUpdate,
      shopName: order.shop_name,
      total: order.total,
    });
    targets.push({ userId: order.user_id, message: (device) => orderUpdateMessage(device, update) });
  }

  let members: string[] = [];
  if (shopUpdate) {
    const { rows: memberRows } = await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${order.shop_id}::uuid`);
    members = memberRows.map((row) => row.user_id);
    for (const userId of members) {
      await recordNotification(userId, `shop-order-closed:${number}`, { kind: "shop_order_closed", orderNumber: number, update: shopUpdate });
      targets.push({ userId, message: (device) => shopOrderClosedMessage(device, { number, update: shopUpdate }) });
    }
  }

  const sent = await pushTo(targets);
  return { buyer: Boolean(buyerUpdate && order.user_id), shop: members.length, sent };
}

/**
 * A return on an order reached `status`: the signed-in buyer hears the shop's answer, the dispute's
 * outcome and the refund; the shop's members hear a new request, a dispute and the outcome. Skipped
 * when the return has moved on since (the later move sends its own).
 */
export async function notifyReturnMoved(number: string, status: ReturnStatus) {
  const { rows } = await db.execute<{ status: ReturnStatus; user_id: string | null; total: number; shop_id: string; shop_name: string }>(sql`
    select r.status, o.user_id, o.total, o.shop_id, s.name as shop_name
    from return_requests r join orders o on o.id = r.order_id join shops s on s.id = o.shop_id
    where o.number = ${number} order by r.created_at limit 1`);
  const found = rows[0];
  if (!found || found.status !== status) return { buyer: false, shop: 0, sent: 0 };

  const updates = returnUpdatesOf(status);
  const targets: Parameters<typeof pushTo>[0] = [];
  if (updates.buyer && found.user_id) {
    const update = { number, update: updates.buyer, shopName: found.shop_name, total: found.total };
    await recordNotification(found.user_id, `order:${number}:${updates.buyer}`, {
      kind: "order_update",
      orderNumber: number,
      update: updates.buyer,
      shopName: found.shop_name,
      total: found.total,
    });
    targets.push({ userId: found.user_id, message: (device) => orderUpdateMessage(device, update) });
  }
  let members: string[] = [];
  const shopUpdate = updates.shop;
  if (shopUpdate) {
    const { rows: memberRows } = await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${found.shop_id}::uuid`);
    members = memberRows.map((row) => row.user_id);
    for (const userId of members) {
      await recordNotification(userId, `shop-return:${number}:${shopUpdate}`, { kind: "shop_order_closed", orderNumber: number, update: shopUpdate });
      targets.push({ userId, message: (device) => shopOrderClosedMessage(device, { number, update: shopUpdate }) });
    }
  }
  const sent = await pushTo(targets);
  return { buyer: Boolean(updates.buyer && found.user_id), shop: members.length, sent };
}
