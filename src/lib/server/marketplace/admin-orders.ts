// Server-only: the admin dashboard's Orders section (PLAN.md 7.2, website, English). Read-only: an
// admin looks an order up (by its number, the buyer's phone or name, or the shop) to answer a buyer
// or a shop, and sees what was ordered, where it goes, its timeline and any return. Moves stay with
// the shop and the buyer; disputes are decided in the Disputes section.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { OrderStatus } from "@/shared/marketplace";

export const ADMIN_ORDER_TABS = ["open", "delivered", "closed", "all"] as const;
export type AdminOrderTab = (typeof ADMIN_ORDER_TABS)[number];
export const isAdminOrderTab = (value: unknown): value is AdminOrderTab => ADMIN_ORDER_TABS.includes(value as AdminOrderTab);

const STATUSES: Record<AdminOrderTab, OrderStatus[]> = {
  open: ["placed", "confirmed", "shipped"],
  delivered: ["delivered"],
  closed: ["cancelled", "rejected", "returned"],
  all: ["placed", "confirmed", "shipped", "delivered", "cancelled", "rejected", "returned"],
};

export const ADMIN_ORDERS_PAGE = 30;

/** A page's end, sent back as `before` for the next page: the exact timestamp and the id. */
export function readOrderCursor(value: string): { at: string; id: string } | null {
  const cut = value.lastIndexOf("_");
  const at = value.slice(0, cut);
  const id = value.slice(cut + 1);
  return cut > 0 && /^\d{4}-\d{2}-\d{2}[ T][\d:.]+([+-]\d{2}(:?\d{2})?|Z)$/.test(at) && /^[0-9a-f-]{36}$/i.test(id) ? { at, id } : null;
}

export type AdminOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  shop: { slug: string; name: string };
  buyer: { name: string; phone: string; member: boolean };
  city: string;
  address: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  cancelReason: string | null;
  placedAt: string;
  items: { name: string; brand: string; variant: string; quantity: number; unitPrice: number }[];
  events: { status: OrderStatus; actor: "buyer" | "shop" | "admin" | "system"; note: string | null; at: string }[];
  return: { status: string; reason: string } | null;
};

/**
 * Orders in one tab, newest first, a page at a time (`before`: the previous page's `next`). `q`
 * finds an order by number, the buyer's phone (any digits of it), name or account email, or the shop's name.
 */
export async function adminOrders(tab: AdminOrderTab, q: string, before: { at: string; id: string } | null): Promise<{ orders: AdminOrder[]; next: string | null }> {
  const statuses = STATUSES[tab];
  const text = q.trim().toLowerCase();
  const digits = text.replace(/\D/g, "");
  // A phone typed the Moroccan way (06…) matches the stored +2126…
  const phone = digits.startsWith("0") ? digits.slice(1) : digits;
  const search = text
    ? sql`and (lower(o.number) like ${"%" + text + "%"} or lower(o.contact_name) like ${"%" + text + "%"} or lower(s.name) like ${"%" + text + "%"}
        or (o.user_id is not null and exists (select 1 from users bu where bu.id = o.user_id and lower(bu.email) = ${text}))
        ${phone.length >= 4 ? sql`or o.phone like ${"%" + phone + "%"}` : sql``})`
    : sql``;
  // One checkout's orders share a timestamp: the id breaks the tie.
  const page = before ? sql`and (o.created_at, o.id) < (${before.at}::timestamptz, ${before.id}::uuid)` : sql``;
  const { rows } = await db.execute<{
    id: string;
    number: string;
    status: OrderStatus;
    shop_slug: string;
    shop_name: string;
    contact_name: string;
    phone: string;
    member: boolean;
    city: { en?: string; fr?: string } | null;
    address: string;
    subtotal: number;
    delivery_fee: number;
    total: number;
    cancel_reason: string | null;
    placed_at: Date | string;
    cursor_at: string;
    items: AdminOrder["items"] | null;
    events: AdminOrder["events"] | null;
    return_status: string | null;
    return_reason: string | null;
  }>(sql`
    select o.id, o.number, o.status, s.slug as shop_slug, s.name as shop_name, o.contact_name, o.phone, o.user_id is not null as member,
      c.names as city, o.address, o.subtotal, o.delivery_fee, o.total, o.cancel_reason, o.created_at as placed_at,
      -- Postgres keeps microseconds, JavaScript dates only milliseconds: the cursor uses Postgres' own text.
      o.created_at::text as cursor_at,
      (select json_agg(json_build_object('name', oi.snapshot->>'name', 'brand', oi.snapshot->>'brand', 'variant', oi.snapshot->>'variant',
          'quantity', oi.quantity, 'unitPrice', oi.unit_price) order by oi.id) from order_items oi where oi.order_id = o.id) as items,
      (select json_agg(json_build_object('status', e.status, 'actor', e.actor, 'note', e.note, 'at', e.created_at) order by e.created_at)
        from order_events e where e.order_id = o.id) as events,
      r.status as return_status, r.reason as return_reason
    from orders o
    join shops s on s.id = o.shop_id
    left join cities c on c.id = o.city_id
    left join lateral (select status, reason from return_requests where order_id = o.id order by created_at desc limit 1) r on true
    where o.status in (${sql.join(statuses.map((status) => sql`${status}`), sql`, `)}) ${search} ${page}
    order by o.created_at desc, o.id desc
    limit ${ADMIN_ORDERS_PAGE + 1}`);
  const pageRows = rows.slice(0, ADMIN_ORDERS_PAGE);
  const last = pageRows.at(-1);
  return {
    next: rows.length > ADMIN_ORDERS_PAGE && last ? `${last.cursor_at}_${last.id}` : null,
    orders: pageRows.map((row) => ({
      id: row.id,
      number: row.number,
      status: row.status,
      shop: { slug: row.shop_slug, name: row.shop_name },
      buyer: { name: row.contact_name, phone: row.phone, member: row.member },
      city: row.city?.en ?? row.city?.fr ?? "",
      address: row.address,
      subtotal: row.subtotal,
      deliveryFee: row.delivery_fee,
      total: row.total,
      cancelReason: row.cancel_reason,
      placedAt: new Date(row.placed_at).toISOString(),
      items: row.items ?? [],
      events: (row.events ?? []).map((event) => ({ ...event, at: new Date(event.at).toISOString() })),
      return: row.return_status ? { status: row.return_status, reason: row.return_reason ?? "" } : null,
    })),
  };
}
