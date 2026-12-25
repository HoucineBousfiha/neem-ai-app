// Server-only: the admin dashboard's Shops section (PLAN.md 7.2, website, English). Admins approve or
// reject shops sent for approval, and act on live ones: a warning, listings hidden or restored, a
// suspension or a reinstatement, each kept in shop_actions (the enforcement record) and in the audit
// trail. The owner hears about approval, rejection, suspension and reinstatement in the inbox.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import { recordNotification } from "@/lib/server/notifications";
import type { DeliveryZone, LocalizedText, ShopStatus } from "@/shared/marketplace";

export const ADMIN_SHOP_TABS = ["pending", "approved", "suspended", "rejected", "draft", "all"] as const;
export type AdminShopTab = (typeof ADMIN_SHOP_TABS)[number];
export const isAdminShopTab = (value: unknown): value is AdminShopTab => ADMIN_SHOP_TABS.includes(value as AdminShopTab);

export type AdminShopAction = { kind: "warning" | "listings_hidden" | "listings_restored" | "suspended" | "reinstated"; reason: string; at: string };

export type AdminShop = {
  id: string;
  slug: string;
  name: string;
  status: ShopStatus;
  city: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  bio: LocalizedText;
  zones: (DeliveryZone & { city: string })[];
  owner: { name: string | null; email: string | null } | null;
  submittedAt: string | null;
  reviewNote: string | null;
  verified: boolean;
  listingsHidden: boolean;
  rating: { avgX100: number | null; count: number };
  liveOffers: number;
  orders: number;
  /** The enforcement record, newest first. */
  actions: AdminShopAction[];
};

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

/** The shops in one tab: waiting ones oldest first (fair queue), the others most recent first. `q`: name, phone, city or owner. */
export async function adminShops(tab: AdminShopTab, q = ""): Promise<AdminShop[]> {
  const text = q.trim().toLowerCase();
  const like = `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  const digits = text.replace(/\D/g, "").replace(/^(212|0)/, "");
  const search = text
    ? sql`and (lower(s.name) like ${like} or s.slug = ${text} or lower(ci.names->>'en') like ${like} or lower(u.email) like ${like}
        or lower(concat_ws(' ', u.first_name, u.last_name)) like ${like} ${digits.length >= 4 ? sql`or s.phone like ${`%${digits}%`}` : sql``})`
    : sql``;
  const order = tab === "pending" ? sql`s.submitted_at asc nulls last` : sql`coalesce(s.reviewed_at, s.updated_at) desc`;
  const { rows } = await db.execute<{
    id: string;
    slug: string;
    name: string;
    status: ShopStatus;
    city: LocalizedText | null;
    phone: string | null;
    whatsapp: string | null;
    instagram: string | null;
    bio: LocalizedText | null;
    submitted_at: Date | string | null;
    review_note: string | null;
    verified_at: Date | string | null;
    listings_hidden_at: Date | string | null;
    rating_avg: number | null;
    rating_count: number;
    owner_first: string | null;
    owner_last: string | null;
    owner_email: string | null;
    live_offers: number;
    orders: number;
    zones: { cityId: string; city: LocalizedText; fee: number; freeOver: number | null; etaDays: number | null }[] | null;
    actions: { kind: AdminShopAction["kind"]; reason: string; at: string }[] | null;
  }>(sql`
    select s.id, s.slug, s.name, s.status, ci.names as city, s.phone, s.whatsapp, s.instagram, s.bio, s.submitted_at,
      s.review_note, s.verified_at, s.listings_hidden_at, s.rating_avg, s.rating_count,
      u.first_name as owner_first, u.last_name as owner_last, u.email as owner_email,
      (select count(*)::int from offers o where o.shop_id = s.id and o.status = 'live') as live_offers,
      (select count(*)::int from orders o where o.shop_id = s.id) as orders,
      (select json_agg(json_build_object('cityId', z.city_id, 'city', zc.names, 'fee', z.fee, 'freeOver', z.free_over, 'etaDays', z.eta_days) order by zc.sort_order)
        from shop_delivery_zones z join cities zc on zc.id = z.city_id where z.shop_id = s.id) as zones,
      (select json_agg(json_build_object('kind', a.kind, 'reason', a.reason, 'at', a.created_at) order by a.created_at desc)
        from shop_actions a where a.shop_id = s.id) as actions
    from shops s
    left join cities ci on ci.id = s.city_id
    left join shop_members m on m.shop_id = s.id and m.role = 'owner'
    left join users u on u.id = m.user_id
    where ${tab === "all" ? sql`true` : sql`s.status = ${tab}`} ${search}
    order by ${order}
    limit 200`);
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    city: row.city?.en ?? row.city?.fr ?? null,
    phone: row.phone,
    whatsapp: row.whatsapp,
    instagram: row.instagram,
    bio: row.bio ?? {},
    zones: (row.zones ?? []).map((zone) => ({
      cityId: zone.cityId,
      city: zone.city?.en ?? zone.cityId,
      fee: zone.fee,
      freeOver: zone.freeOver,
      etaDays: zone.etaDays,
    })),
    owner: row.owner_email || row.owner_first ? { name: [row.owner_first, row.owner_last].filter(Boolean).join(" ") || null, email: row.owner_email } : null,
    submittedAt: iso(row.submitted_at),
    reviewNote: row.review_note,
    verified: row.verified_at !== null,
    listingsHidden: row.listings_hidden_at !== null,
    rating: { avgX100: row.rating_avg, count: row.rating_count },
    liveOffers: row.live_offers,
    orders: row.orders,
    actions: (row.actions ?? []).map((action) => ({ ...action, at: iso(action.at)! })),
  }));
}

export type ShopStatusNotice = "approved" | "rejected" | "suspended" | "reinstated";

async function tellOwners(shopId: string, status: ShopStatusNotice, key: string) {
  const { rows } = await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${shopId}::uuid and role = 'owner'`);
  for (const row of rows) await recordNotification(row.user_id, key, { kind: "shop_status", status });
}

export type AdminShopResult = { status: "done"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed" };

/**
 * Approves a shop sent for approval, or rejects it with a note the owner sees (they can fix it and
 * send it again). Deciding the same way twice is a success.
 */
export async function reviewShop(adminId: string, shopId: string, decision: "approved" | "rejected", note: string | null): Promise<AdminShopResult> {
  const result = await db.transaction(async (tx): Promise<AdminShopResult> => {
    const { rows } = await tx.execute<{ status: ShopStatus }>(sql`select status from shops where id = ${shopId}::uuid for update`);
    const shop = rows[0];
    if (!shop) return { status: "not_found" };
    if (shop.status === decision) return { status: "done", repeat: true };
    if (shop.status !== "pending") return { status: "not_allowed" };
    await tx.execute(sql`
      update shops set status = ${decision}, review_note = ${decision === "rejected" ? note : null}, reviewed_by = ${adminId}, reviewed_at = now(), updated_at = now()
      where id = ${shopId}::uuid`);
    return { status: "done", repeat: false };
  });
  if (result.status === "done" && !result.repeat) {
    await logAdminAction(adminId, decision === "approved" ? "shop.approve" : "shop.reject", { type: "shop", id: shopId }, note ? { note } : {});
    await tellOwners(shopId, decision, `shop-status:${shopId}:${decision}:${Date.now()}`);
  }
  return result;
}

export const SHOP_ACTIONS = ["warn", "hide_listings", "restore_listings", "suspend", "reinstate"] as const;
export type ShopActionName = (typeof SHOP_ACTIONS)[number];
export const isShopAction = (value: unknown): value is ShopActionName => SHOP_ACTIONS.includes(value as ShopActionName);

const KIND: Record<ShopActionName, AdminShopAction["kind"]> = {
  warn: "warning",
  hide_listings: "listings_hidden",
  restore_listings: "listings_restored",
  suspend: "suspended",
  reinstate: "reinstated",
};

/**
 * An enforcement step on a shop, with its reason (kept in the record). A warning works on any live or
 * suspended shop; hiding listings and suspending on a live one; restoring listings when they are
 * hidden; reinstating a suspended shop. Asking for a state the shop is already in is a success.
 */
export async function actOnShop(adminId: string, shopId: string, action: ShopActionName, reason: string): Promise<AdminShopResult> {
  const result = await db.transaction(async (tx): Promise<AdminShopResult> => {
    const { rows } = await tx.execute<{ status: ShopStatus; hidden: boolean }>(sql`
      select status, listings_hidden_at is not null as hidden from shops where id = ${shopId}::uuid for update`);
    const shop = rows[0];
    if (!shop) return { status: "not_found" };
    if (action === "suspend" && shop.status === "suspended") return { status: "done", repeat: true };
    if (action === "reinstate" && shop.status === "approved") return { status: "done", repeat: true };
    if (action === "hide_listings" && shop.hidden) return { status: "done", repeat: true };
    if (action === "restore_listings" && !shop.hidden) return { status: "done", repeat: true };
    const allowed =
      action === "warn"
        ? shop.status === "approved" || shop.status === "suspended"
        : action === "reinstate"
          ? shop.status === "suspended"
          : action === "restore_listings"
            ? true
            : shop.status === "approved";
    if (!allowed) return { status: "not_allowed" };
    if (action === "suspend") await tx.execute(sql`update shops set status = 'suspended', updated_at = now() where id = ${shopId}::uuid`);
    if (action === "reinstate") await tx.execute(sql`update shops set status = 'approved', updated_at = now() where id = ${shopId}::uuid`);
    if (action === "hide_listings") await tx.execute(sql`update shops set listings_hidden_at = now(), updated_at = now() where id = ${shopId}::uuid`);
    if (action === "restore_listings") await tx.execute(sql`update shops set listings_hidden_at = null, updated_at = now() where id = ${shopId}::uuid`);
    await tx.execute(sql`insert into shop_actions (shop_id, kind, reason, admin_id) values (${shopId}::uuid, ${KIND[action]}, ${reason}, ${adminId})`);
    return { status: "done", repeat: false };
  });
  if (result.status === "done" && !result.repeat) {
    await logAdminAction(adminId, `shop.${action}`, { type: "shop", id: shopId }, { reason });
    if (action === "suspend" || action === "reinstate") await tellOwners(shopId, action === "suspend" ? "suspended" : "reinstated", `shop-status:${shopId}:${action}:${Date.now()}`);
  }
  return result;
}
