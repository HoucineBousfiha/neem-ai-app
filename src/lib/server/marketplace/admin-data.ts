// Server-only: the admin dashboard's control over the rest of the marketplace's data (PLAN.md 7.2,
// website, English): shops' offers (price, stock, hidden or live), brands, categories, cities, the
// moves and delivery details of an order, a shop's contact details, the activity log, and one search
// across everything. Every change goes in the audit trail.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import { publicImageUrl } from "@/lib/server/imagekit";
import { checkMove, type ListingPromotion, type LocalizedText, type OrderStatus } from "@/shared/marketplace";

import type { AdminOfferPrice, AdminOrderContact, AdminShopDetails, AdminTerm } from "./admin-forms";
import { offerPromotion } from "./promotion-sql";
import { applyMove } from "./seller-orders";

const LIST_MAX = 200;
const iso = (value: Date | string) => new Date(value).toISOString();
const like = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export type AdminResult = { status: "done"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed" } | { status: "taken" };

// ─── Offers ─────────────────────────────────────────────────────────────────────────────────────

export const ADMIN_OFFER_TABS = ["live", "paused", "hidden", "out", "all"] as const;
export type AdminOfferTab = (typeof ADMIN_OFFER_TABS)[number];
export const isAdminOfferTab = (value: unknown): value is AdminOfferTab => ADMIN_OFFER_TABS.includes(value as AdminOfferTab);

export type AdminOffer = {
  id: string;
  status: "live" | "paused" | "hidden";
  product: { slug: string; name: string; brand: string; image: string | null; status: string };
  shop: { slug: string; name: string; status: string };
  variants: { id: string; label: string; price: number; compareAtPrice: number | null; stock: number; reserved: number; active: boolean }[];
  /** The promotion it is in, or the next one; `variants` are without it. */
  promotion: ListingPromotion | null;
  updatedAt: string;
};

/** Offers in one tab, last changed first; `q` matches the product, its brand or the shop. `out`: live, with nothing left to sell. */
export async function adminOffers(tab: AdminOfferTab, q: string): Promise<AdminOffer[]> {
  const text = q.trim().toLowerCase();
  const available = sql`exists (select 1 from offer_variants ov where ov.offer_id = o.id and ov.active and ov.stock > ov.reserved)`;
  const filter = tab === "all" ? sql`true` : tab === "out" ? sql`o.status = 'live' and not ${available}` : sql`o.status = ${tab}`;
  const search = text ? sql`and (lower(b.name || ' ' || p.name) like ${like(text)} or lower(s.name) like ${like(text)} or p.slug = ${text})` : sql``;
  const { rows } = await db.execute<{
    id: string;
    status: AdminOffer["status"];
    product_slug: string;
    product_name: string;
    brand: string;
    product_status: string;
    images: { path: string }[] | null;
    shop_slug: string;
    shop_name: string;
    shop_status: string;
    updated_at: Date | string;
    variants: AdminOffer["variants"] | null;
    promotion: ListingPromotion | null;
  }>(sql`
    select o.id, o.status, p.slug as product_slug, p.name as product_name, b.name as brand, p.status as product_status, p.images,
      s.slug as shop_slug, s.name as shop_name, s.status as shop_status, o.updated_at,
      (select json_agg(json_build_object('id', ov.id, 'label', v.label, 'price', ov.price, 'compareAtPrice', ov.compare_at_price,
          'stock', ov.stock, 'reserved', ov.reserved, 'active', ov.active) order by v.sort_order, v.label)
        from offer_variants ov join product_variants v on v.id = ov.variant_id where ov.offer_id = o.id) as variants,
      ${offerPromotion(sql`o.id`)} as promotion
    from offers o
    join catalog_products p on p.id = o.product_id
    join brands b on b.id = p.brand_id
    join shops s on s.id = o.shop_id
    where ${filter} ${search}
    order by o.updated_at desc, o.id
    limit ${LIST_MAX}`);
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    product: {
      slug: row.product_slug,
      name: row.product_name,
      brand: row.brand,
      status: row.product_status,
      image: row.images?.[0] ? publicImageUrl(row.images[0].path, "w-200,h-200,c-at_max,q-80") : null,
    },
    shop: { slug: row.shop_slug, name: row.shop_name, status: row.shop_status },
    variants: row.variants ?? [],
    promotion: row.promotion,
    updatedAt: iso(row.updated_at),
  }));
}

/** Takes one offer off the marketplace (the shop can't relist it), or puts it back as the shop had it. */
export async function setOfferVisibility(adminId: string, offerId: string, action: "hide" | "show", reason: string): Promise<AdminResult> {
  const { rows } = await db.execute<{ status: string }>(sql`select status from offers where id = ${offerId}::uuid`);
  if (!rows[0]) return { status: "not_found" };
  if (action === "hide" && rows[0].status === "hidden") return { status: "done", repeat: true };
  // "Show" only undoes a hide: a shop that paused its own offer decides when it comes back.
  if (action === "show" && rows[0].status !== "hidden") return { status: "not_allowed" };
  // Back to what the shop had chosen before the hide: live or paused.
  const before = await db.execute<{ was: string | null }>(sql`
    select details->>'was' as was from admin_actions where subject_type = 'offer' and subject_id = ${offerId} and action = 'offer.hide' order by created_at desc limit 1`);
  const next = action === "hide" ? "hidden" : before.rows[0]?.was === "paused" ? "paused" : "live";
  await db.execute(sql`update offers set status = ${next}, updated_at = now() where id = ${offerId}::uuid`);
  await logAdminAction(adminId, `offer.${action}`, { type: "offer", id: offerId }, { reason, ...(action === "hide" ? { was: rows[0].status } : {}) });
  return { status: "done", repeat: false };
}

/** Corrects an offer's prices and stock. Stock can't go under what open orders already hold. */
export async function editOffer(adminId: string, offerId: string, lines: AdminOfferPrice[]): Promise<AdminResult> {
  const result = await db.transaction(async (tx): Promise<AdminResult> => {
    const { rows } = await tx.execute<{ id: string; reserved: number }>(sql`select id, reserved from offer_variants where offer_id = ${offerId}::uuid for update`);
    if (rows.length === 0) return { status: "not_found" };
    for (const line of lines) {
      const row = rows.find((candidate) => candidate.id === line.id);
      if (!row) return { status: "not_found" };
      if (line.stock < row.reserved) return { status: "not_allowed" };
    }
    for (const line of lines) {
      // A former price that is no longer higher isn't a promotion.
      await tx.execute(sql`
        update offer_variants set price = ${line.price}, stock = ${line.stock},
          compare_at_price = case when compare_at_price > ${line.price} then compare_at_price end, updated_at = now()
        where id = ${line.id}::uuid`);
    }
    await tx.execute(sql`update offers set updated_at = now() where id = ${offerId}::uuid`);
    return { status: "done", repeat: false };
  });
  if (result.status === "done") await logAdminAction(adminId, "offer.edit", { type: "offer", id: offerId }, { lines });
  return result;
}

// ─── Brands, categories and cities ──────────────────────────────────────────────────────────────

export type AdminBrand = { id: string; slug: string; name: string; active: boolean; products: number; offers: number; createdAt: string };
export type AdminCategoryRow = { id: string; parentId: string | null; names: LocalizedText; sortOrder: number; active: boolean; products: number };
export type AdminCity = { id: string; names: LocalizedText; region: string | null; sortOrder: number; active: boolean; shops: number; orders: number };

export async function adminBrands(): Promise<AdminBrand[]> {
  const { rows } = await db.execute<{ id: string; slug: string; name: string; status: string; products: number; offers: number; created_at: Date | string }>(sql`
    select b.id, b.slug, b.name, b.status, b.created_at,
      (select count(*)::int from catalog_products p where p.brand_id = b.id and p.status = 'published') as products,
      (select count(*)::int from offers o join catalog_products p on p.id = o.product_id where p.brand_id = b.id and o.status = 'live') as offers
    from brands b order by lower(b.name)`);
  return rows.map((row) => ({ id: row.id, slug: row.slug, name: row.name, active: row.status === "active", products: row.products, offers: row.offers, createdAt: iso(row.created_at) }));
}

export async function adminCategories(): Promise<AdminCategoryRow[]> {
  const { rows } = await db.execute<{ id: string; parent_id: string | null; names: LocalizedText; sort_order: number; active: boolean; products: number }>(sql`
    select c.id, c.parent_id, c.names, c.sort_order, c.active,
      (select count(*)::int from catalog_products p where p.category_id = c.id and p.status = 'published') as products
    from categories c order by c.sort_order, c.id`);
  return rows.map((row) => ({ id: row.id, parentId: row.parent_id, names: row.names, sortOrder: row.sort_order, active: row.active, products: row.products }));
}

export async function adminCities(): Promise<AdminCity[]> {
  const { rows } = await db.execute<{ id: string; names: LocalizedText; region: string | null; sort_order: number; active: boolean; shops: number; orders: number }>(sql`
    select c.id, c.names, c.region, c.sort_order, c.active,
      (select count(distinct z.shop_id)::int from shop_delivery_zones z join shops s on s.id = z.shop_id and s.status = 'approved' where z.city_id = c.id) as shops,
      (select count(*)::int from orders o where o.city_id = c.id) as orders
    from cities c order by c.sort_order, c.id`);
  return rows.map((row) => ({ id: row.id, names: row.names, region: row.region, sortOrder: row.sort_order, active: row.active, shops: row.shops, orders: row.orders }));
}

/** Renames a brand, and shows or hides it in search suggestions and to shops adding a product. */
export async function editBrand(adminId: string, id: string, edit: { name: string; active: boolean }): Promise<AdminResult> {
  const { rows: same } = await db.execute(sql`select 1 from brands where lower(name) = lower(${edit.name}) and id <> ${id}::uuid`);
  if (same.length > 0) return { status: "taken" };
  const { rows } = await db.execute(sql`update brands set name = ${edit.name}, status = ${edit.active ? "active" : "hidden"} where id = ${id}::uuid returning id`);
  if (rows.length === 0) return { status: "not_found" };
  await logAdminAction(adminId, "brand.edit", { type: "brand", id }, edit);
  return { status: "done", repeat: false };
}

/** Names, place in the list, and whether the app offers it: a category or a city. */
export async function editTerm(adminId: string, kind: "category" | "city", id: string, edit: AdminTerm): Promise<AdminResult> {
  const table = kind === "category" ? sql`categories` : sql`cities`;
  const { rows } = await db.execute(sql`
    update ${table} set names = names || ${JSON.stringify(edit.names)}::jsonb, sort_order = ${edit.sortOrder}, active = ${edit.active} where id = ${id} returning id`);
  if (rows.length === 0) return { status: "not_found" };
  await logAdminAction(adminId, `${kind}.edit`, { type: kind, id }, edit);
  return { status: "done", repeat: false };
}

// ─── Orders and shops ───────────────────────────────────────────────────────────────────────────

/**
 * Moves an order for the shop or the buyer (one of them asked Neem to). The same rules as theirs,
 * and the same stock effect. After delivery a return goes through Disputes, never from here.
 */
export async function moveOrder(adminId: string, orderId: string, to: OrderStatus, note: string | null): Promise<AdminResult & { number?: string }> {
  const result = await db.transaction(async (tx): Promise<AdminResult & { number?: string }> => {
    const { rows } = await tx.execute<{ number: string; status: OrderStatus }>(sql`select number, status from orders where id = ${orderId}::uuid for update`);
    const order = rows[0];
    if (!order) return { status: "not_found" };
    if (order.status === to) return { status: "done", repeat: true, number: order.number };
    const move = checkMove(order.status, to, "admin");
    if (!move.allowed || move.stock === "restock") return { status: "not_allowed" };
    await applyMove(tx, orderId, to, move.stock, { actor: "admin", id: adminId, reason: null, note });
    return { status: "done", repeat: false, number: order.number };
  });
  if (result.status === "done" && !result.repeat) await logAdminAction(adminId, "order.move", { type: "order", id: orderId }, { to, ...(note ? { note } : {}) });
  return result;
}

/** Corrects who and where an order goes to, until it ships. */
export async function editOrderContact(adminId: string, orderId: string, contact: AdminOrderContact): Promise<AdminResult> {
  const { rows } = await db.execute(sql`
    update orders set contact_name = ${contact.name}, phone = ${contact.phone}, address = ${contact.address}, updated_at = now()
    where id = ${orderId}::uuid and status in ('placed', 'confirmed') returning id`);
  if (rows.length === 0) {
    const { rows: found } = await db.execute(sql`select 1 from orders where id = ${orderId}::uuid`);
    return { status: found.length > 0 ? "not_allowed" : "not_found" };
  }
  // The log says it changed, not the buyer's details (they live on the order only).
  await logAdminAction(adminId, "order.edit_contact", { type: "order", id: orderId });
  return { status: "done", repeat: false };
}

/** Corrects a shop's name and contact details. */
export async function editShopDetails(adminId: string, shopId: string, details: AdminShopDetails): Promise<AdminResult> {
  const { rows } = await db.execute(sql`
    update shops set name = ${details.name}, phone = ${details.phone}, whatsapp = ${details.whatsapp}, instagram = ${details.instagram}, updated_at = now()
    where id = ${shopId}::uuid returning id`);
  if (rows.length === 0) return { status: "not_found" };
  await logAdminAction(adminId, "shop.edit", { type: "shop", id: shopId }, { name: details.name });
  return { status: "done", repeat: false };
}

// ─── Activity and search ────────────────────────────────────────────────────────────────────────

export type AdminActivity = { id: string; action: string; admin: string; subject: { type: string; id: string; label: string | null }; note: string | null; at: string };

/** What admins changed, newest first, with the name of what each change was about. */
export async function adminActivity(): Promise<AdminActivity[]> {
  const { rows } = await db.execute<{ id: string; action: string; admin: string | null; subject_type: string; subject_id: string; label: string | null; note: string | null; created_at: Date | string }>(sql`
    select a.id, a.action, coalesce(nullif(concat_ws(' ', u.first_name, u.last_name), ''), u.email) as admin, a.subject_type, a.subject_id,
      coalesce(a.details->>'reason', a.details->>'note') as note, a.created_at,
      case a.subject_type
        when 'shop' then (select name from shops where id::text = a.subject_id)
        when 'shop_verification' then (select s.name from shop_verifications v join shops s on s.id = v.shop_id where v.id::text = a.subject_id)
        when 'catalog_product' then (select b.name || ' ' || p.name from catalog_products p join brands b on b.id = p.brand_id where p.id::text = a.subject_id)
        when 'product_correction' then (select b.name || ' ' || p.name from product_corrections pc join catalog_products p on p.id = pc.product_id join brands b on b.id = p.brand_id where pc.id::text = a.subject_id)
        when 'content_report' then (select coalesce(r.seen->>'title', left(r.seen->>'text', 60)) from content_reports r where r.id::text = a.subject_id)
        when 'product_scan_report' then (select coalesce(s.name, b.name || ' ' || p.name) from product_scan_reports r left join products s on s.id = r.product_id left join catalog_products p on p.id = r.catalog_product_id left join brands b on b.id = p.brand_id where r.id::text = a.subject_id)
        when 'offer' then (select p.name || ' · ' || s.name from offers o join catalog_products p on p.id = o.product_id join shops s on s.id = o.shop_id where o.id::text = a.subject_id)
        when 'order' then (select number from orders where id::text = a.subject_id)
        when 'return_request' then (select o.number from return_requests r join orders o on o.id = r.order_id where r.id::text = a.subject_id)
        when 'blocked_phone' then (select phone from blocked_phones where id::text = a.subject_id)
        when 'review' then (select p.name from reviews r join catalog_products p on p.id = r.product_id where r.id::text = a.subject_id)
        when 'brand' then (select name from brands where id::text = a.subject_id)
        when 'category' then (select names->>'en' from categories where id = a.subject_id)
        when 'city' then (select names->>'en' from cities where id = a.subject_id)
      end as label
    from admin_actions a
    left join users u on u.id = a.admin_id
    order by a.created_at desc
    limit ${LIST_MAX}`);
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    admin: row.admin ?? "Former admin",
    subject: { type: row.subject_type, id: row.subject_id, label: row.label },
    note: row.note,
    at: iso(row.created_at),
  }));
}

export type AdminFound = { kind: "order" | "shop" | "product" | "user"; id: string; title: string; detail: string; status: string; q: string };

/** One search across orders, shops, products and accounts: a few of each. */
export async function adminSearch(q: string): Promise<AdminFound[]> {
  const text = q.trim().toLowerCase();
  if (text.length < 2) return [];
  const digits = text.replace(/\D/g, "").replace(/^(212|0)/, "");
  const [orders, shops, products, users] = await Promise.all([
    db.execute<{ id: string; number: string; contact_name: string; shop: string; status: string }>(sql`
      select o.id, o.number, o.contact_name, s.name as shop, o.status from orders o join shops s on s.id = o.shop_id
      where lower(o.number) like ${like(text)} or lower(o.contact_name) like ${like(text)} ${digits.length >= 4 ? sql`or o.phone like ${like(digits)}` : sql``}
      order by o.created_at desc limit 5`),
    db.execute<{ id: string; name: string; slug: string; status: string }>(sql`
      select id, name, slug, status from shops where lower(name) like ${like(text)} or slug = ${text} order by lower(name) limit 5`),
    db.execute<{ id: string; slug: string; name: string; brand: string; status: string }>(sql`
      select p.id, p.slug, p.name, b.name as brand, p.status from catalog_products p join brands b on b.id = p.brand_id
      where p.status in ('published', 'hidden', 'pending_review') and (lower(b.name || ' ' || p.name) like ${like(text)} or p.slug = ${text}) order by p.status = 'published' desc, lower(p.name) limit 5`),
    db.execute<{ id: string; name: string | null; email: string | null; deleted: boolean }>(sql`
      select id, nullif(concat_ws(' ', first_name, last_name), '') as name, email, deleted_at is not null as deleted from users
      where lower(email) like ${like(text)} or lower(concat_ws(' ', first_name, last_name)) like ${like(text)} order by created_at desc limit 5`),
  ]);
  return [
    ...orders.rows.map((row) => ({ kind: "order" as const, id: row.id, title: row.number, detail: `${row.contact_name} · ${row.shop}`, status: row.status, q: row.number })),
    ...shops.rows.map((row) => ({ kind: "shop" as const, id: row.id, title: row.name, detail: row.slug, status: row.status, q: row.name })),
    ...products.rows.map((row) => ({ kind: "product" as const, id: row.id, title: row.name, detail: row.brand, status: row.status, q: row.slug })),
    ...users.rows.map((row) => ({ kind: "user" as const, id: row.id, title: row.name ?? row.email ?? row.id, detail: row.email ?? "", status: row.deleted ? "deleted" : "active", q: row.id })),
  ];
}
