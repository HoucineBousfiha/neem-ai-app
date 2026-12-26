// Server-only: one checkout for the whole cart, split into one order per shop (PLAN.md 7.2). The cart
// is priced again here, from the database; the stock of every line is reserved in the same
// transaction as the orders are written, so two buyers can never take the last unit twice.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { hashOrderToken } from "@/lib/server/public-access";
import { type CartLine, type CheckoutResult, type PlacedOrder, tooManyWaiting } from "@/shared/marketplace";

import { priceCart } from "./cart";
import { orderingState } from "./order-safety";

export type CheckoutInput = {
  requestId: string;
  lines: CartLine[];
  /** What the buyer was shown to pay, all orders together (centimes); null from an older app. */
  expectedTotal: number | null;
  cityId: string;
  contactName: string;
  phone: string; // E.164
  address: string;
  note: string | null;
  locale: string;
};

export type Buyer = { userId: string } | { guestId: string };

export type { CheckoutResult, PlacedOrder } from "@/shared/marketplace";

// No 0/O or 1/I/L: the number is read out over the phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function orderNumber() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `NM-${Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("")}`;
}

/**
 * A guest's token for one order, derived from the checkout's request id and the shop with a server
 * secret: the same tap retried gets the same links back, while the database keeps only their hashes.
 */
async function guestToken(requestId: string, shopId: string) {
  const secret = process.env.ORDER_TOKEN_SECRET ?? process.env.CLERK_SECRET_KEY ?? "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`order-token:${requestId}:${shopId}`)));
  return btoa(String.fromCharCode(...mac))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

class StockTaken extends Error {}
class Refused extends Error {
  constructor(readonly status: "too_many_waiting" | "phone_blocked") {
    super(status);
  }
}

type ShopRow = { id: string; slug: string; name: string; phone: string | null; whatsapp: string | null };

export async function placeCheckout(input: CheckoutInput, buyer: Buyer): Promise<CheckoutResult> {
  const userId = "userId" in buyer ? buyer.userId : null;
  const guestId = "guestId" in buyer ? buyer.guestId : null;

  // The same tap again (a retry after a lost answer): the orders it already placed.
  const replay = await placedBefore(input.requestId, userId, guestId);
  if (replay) return replay;

  const cart = await priceCart(input.lines, input.cityId);
  // Dearer than what they saw (a promotion ended, a price went up): they look again before paying more.
  const dearer = input.expectedTotal !== null && cart.grandTotal > input.expectedTotal;
  if (!cart.orderable || cart.gone.length > 0 || dearer) return { status: "cart_changed", cart };

  const { rows: shopRows } = await db.execute<ShopRow & { line_id: string }>(sql`
    select distinct on (ov.id) ov.id as line_id, s.id, s.slug, s.name, s.phone, s.whatsapp
    from offer_variants ov join offers o on o.id = ov.offer_id join shops s on s.id = o.shop_id
    where ov.id in (${sql.join(
      input.lines.map((line) => sql`${line.offerVariantId}::uuid`),
      sql`, `,
    )})`);
  const shopOfLine = new Map(shopRows.map((row) => [row.line_id, row]));

  try {
    const placed = await db.transaction(async (tx) => {
      // One checkout at a time per number and buyer, so a burst can't slip past the limit.
      const ordering = await orderingState(tx, { phone: input.phone, userId, guestId, requestId: input.requestId });
      if (ordering.blocked) throw new Refused("phone_blocked");
      if (tooManyWaiting(ordering.waiting, Boolean(userId))) throw new Refused("too_many_waiting");

      // Reserve every line, or nothing: a line whose stock went meanwhile stops the whole checkout.
      for (const line of input.lines) {
        const { rows } = await tx.execute(sql`
          update offer_variants set reserved = reserved + ${line.quantity}
          where id = ${line.offerVariantId}::uuid and active and stock - reserved >= ${line.quantity}
          returning id`);
        if (rows.length === 0) throw new StockTaken();
      }

      const { rows: checkoutRows } = await tx.execute<{ id: string }>(sql`
        insert into checkouts (user_id, guest_id, request_id, contact_name, phone, city_id, address, note, locale)
        values (${userId}, ${guestId}, ${input.requestId}::uuid, ${input.contactName}, ${input.phone}, ${input.cityId},
          ${input.address}, ${input.note}, ${input.locale})
        returning id`);
      const checkoutId = checkoutRows[0]!.id;

      const orders: PlacedOrder[] = [];
      for (const group of cart.shops) {
        const shop = shopOfLine.get(group.lines[0]!.offerVariantId)!;
        const token = guestId ? await guestToken(input.requestId, shop.id) : null;
        const fee = group.delivery.delivers ? group.delivery.fee : 0;
        const number = orderNumber();
        const { rows: orderRows } = await tx.execute<{ id: string }>(sql`
          insert into orders (number, checkout_id, shop_id, user_id, guest_token_hash, subtotal, delivery_fee, total,
            contact_name, phone, city_id, address)
          values (${number}, ${checkoutId}::uuid, ${shop.id}::uuid, ${userId}, ${token ? await hashOrderToken(token) : null},
            ${group.subtotal}, ${fee}, ${group.total}, ${input.contactName}, ${input.phone}, ${input.cityId}, ${input.address})
          returning id`);
        const orderId = orderRows[0]!.id;
        await tx.execute(sql`
          insert into order_events (order_id, status, actor, actor_id) values (${orderId}::uuid, 'placed', 'buyer', ${userId})`);
        for (const line of group.lines) {
          await tx.execute(sql`
            insert into order_items (order_id, offer_variant_id, product_id, snapshot, unit_price, quantity)
            select ${orderId}::uuid, ov.id, o.product_id, ${JSON.stringify({
              name: line.product.name,
              brand: line.product.brand,
              variant: line.variantLabel,
              imagePath: line.product.imagePath,
            })}::jsonb, ${line.unitPrice}, ${line.quantity}
            from offer_variants ov join offers o on o.id = ov.offer_id where ov.id = ${line.offerVariantId}::uuid`);
        }
        orders.push({
          number,
          shop: { slug: shop.slug, name: shop.name, phone: shop.phone, whatsapp: shop.whatsapp },
          itemCount: group.lines.reduce((total, line) => total + line.quantity, 0),
          total: group.total,
          token,
        });
      }

      // Ordered: those lines leave the signed-in buyer's saved cart (the device empties its own).
      if (userId) {
        await tx.execute(sql`
          delete from cart_items where user_id = ${userId} and offer_variant_id in (${sql.join(
            input.lines.map((line) => sql`${line.offerVariantId}::uuid`),
            sql`, `,
          )})`);
      }
      return { checkoutId, orders };
    });
    return { status: "placed", ...placed, grandTotal: cart.grandTotal, phone: input.phone };
  } catch (err) {
    if (err instanceof Refused) return { status: err.status };
    if (err instanceof StockTaken) return { status: "cart_changed", cart: await priceCart(input.lines, input.cityId) };
    // Two taps of the same request at once: the second lost the race on request_id.
    if ((err as { cause?: { code?: string } }).cause?.code === "23505" || (err as { code?: string }).code === "23505") {
      return (await placedBefore(input.requestId, userId, guestId)) ?? { status: "conflict" };
    }
    throw err;
  }
}

async function placedBefore(requestId: string, userId: string | null, guestId: string | null): Promise<CheckoutResult | null> {
  const { rows } = await db.execute<{
    checkout_id: string;
    user_id: string | null;
    guest_id: string | null;
    phone: string;
    number: string;
    total: number;
    shop_id: string;
    slug: string;
    name: string;
    shop_phone: string | null;
    whatsapp: string | null;
    item_count: number;
  }>(sql`
    select c.id as checkout_id, c.user_id, c.guest_id, c.phone, o.number, o.total, s.id as shop_id, s.slug, s.name,
      s.phone as shop_phone, s.whatsapp, (select coalesce(sum(quantity), 0)::int from order_items where order_id = o.id) as item_count
    from checkouts c join orders o on o.checkout_id = c.id join shops s on s.id = o.shop_id
    where c.request_id = ${requestId}::uuid
    order by o.created_at, o.number`);
  if (rows.length === 0) return null;
  const first = rows[0]!;
  // Only whoever placed it gets it back.
  if (first.user_id !== userId || first.guest_id !== guestId) return { status: "conflict" };
  const orders: PlacedOrder[] = [];
  for (const row of rows) {
    orders.push({
      number: row.number,
      shop: { slug: row.slug, name: row.name, phone: row.shop_phone, whatsapp: row.whatsapp },
      itemCount: row.item_count,
      total: row.total,
      token: guestId ? await guestToken(requestId, row.shop_id) : null,
    });
  }
  return {
    status: "placed",
    checkoutId: first.checkout_id,
    orders,
    grandTotal: orders.reduce((total, order) => total + order.total, 0),
    phone: first.phone,
  };
}
