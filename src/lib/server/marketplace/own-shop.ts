// Server-only: orders a shop placed with itself. The shop marks its own orders delivered, so without
// this its team could order, deliver and give itself five stars.

import { sql } from "drizzle-orm";

/**
 * Whether an order (`o` is the orders table) comes from the shop's own team: a member's account, the
 * shop's phone or WhatsApp number, or a number a member orders with on their account.
 */
export const fromOwnShop = sql`(
  exists (select 1 from shops os where os.id = o.shop_id and o.phone in (os.phone, os.whatsapp))
  or exists (
    select 1 from shop_members om where om.shop_id = o.shop_id
      and (om.user_id = o.user_id or exists (select 1 from orders mo where mo.user_id = om.user_id and mo.phone = o.phone))
  ))`;
