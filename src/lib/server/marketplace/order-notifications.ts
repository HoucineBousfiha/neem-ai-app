// Server-only: tells a shop about its new orders (PLAN.md 7.2, seller orders): each member of the
// shop (owner and staff) gets it in the app's notification inbox and as a push on each device that
// allows notifications. Run from an Inngest step after checkout; safe to repeat (the inbox keeps one
// per order and member, and a retried step only resends pushes).

import { inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { pushDevices } from "@/db/schema";
import { fcmConfigured, sendFcm } from "@/lib/server/fcm";
import { recordNotification } from "@/lib/server/notifications";
import { forgetDevice } from "@/lib/server/reminders";
import { shopOrderMessage } from "@/lib/server/shop-order-message";

export async function notifyNewOrders(numbers: readonly string[]) {
  if (numbers.length === 0) return { orders: 0, sent: 0 };
  const { rows } = await db.execute<{ number: string; total: number; user_id: string }>(sql`
    select o.number, o.total, m.user_id
    from orders o join shop_members m on m.shop_id = o.shop_id
    where o.number in (${sql.join(
      numbers.map((number) => sql`${number}`),
      sql`, `,
    )}) and o.status = 'placed'`);

  for (const row of rows) {
    await recordNotification(row.user_id, `shop-order:${row.number}`, { kind: "shop_order", orderNumber: row.number, total: row.total });
  }
  if (!fcmConfigured || rows.length === 0) return { orders: rows.length, sent: 0 };

  const devices = await db
    .select()
    .from(pushDevices)
    .where(inArray(pushDevices.userId, [...new Set(rows.map((row) => row.user_id))]));
  let sent = 0;
  for (const row of rows) {
    for (const device of devices.filter((candidate) => candidate.userId === row.user_id)) {
      try {
        const result = await sendFcm(shopOrderMessage(device, { number: row.number, total: row.total }));
        if (result === "unregistered") await forgetDevice(device.id);
        else sent++;
      } catch (err) {
        console.error("New order push failed:", err instanceof Error ? err.message : err);
      }
    }
  }
  return { orders: rows.length, sent };
}
