// Server-only: the admin dashboard's Catalog section (PLAN.md 7.2, website, English). Admins find
// published and hidden products, edit their shared data (name, category, descriptions, ingredients,
// the Simulate decision), hide one from buyers or show it again, and merge a duplicate into the
// product that stays. Every step goes in the audit trail. New products waiting for review live in
// the New products section (admin-products.ts).

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ProductIngredients } from "@/db/schema";
import { logAdminAction } from "@/lib/server/admin";
import { publicImageUrl } from "@/lib/server/imagekit";
import type { CatalogEdit, LocalizedText } from "@/shared/marketplace";

export const ADMIN_CATALOG_TABS = ["published", "hidden"] as const;
export type AdminCatalogTab = (typeof ADMIN_CATALOG_TABS)[number];
export const isAdminCatalogTab = (value: unknown): value is AdminCatalogTab => ADMIN_CATALOG_TABS.includes(value as AdminCatalogTab);

export type AdminCatalogProduct = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  categoryId: string;
  category: string;
  description: LocalizedText;
  ingredients: ProductIngredients | null;
  concerns: string[];
  simulation: "proposed_yes" | "proposed_no" | "eligible" | "ineligible";
  status: AdminCatalogTab;
  image: string | null;
  variants: string[];
  liveOffers: number;
  orders: number;
  reviewNote: string | null;
  updatedAt: string;
};

export type AdminCategory = { id: string; name: string };

/** Products in one tab, matched by name or brand (`q`), most recently changed first. */
export async function adminCatalog(tab: AdminCatalogTab, q: string): Promise<{ products: AdminCatalogProduct[]; categories: AdminCategory[] }> {
  const text = q.trim().toLowerCase();
  const words = text.split(/\s+/).filter(Boolean).slice(0, 8);
  // search_text is lower-cased and without accents (migration 0031); each word is read the same way
  // and must appear somewhere (name, brand, category, ingredients).
  const search = text
    ? sql`and ((${sql.join(words.map((word) => sql`p.search_text like '%' || catalog_search_normalize(${word}) || '%'`), sql` and `)}) or p.slug = ${text})`
    : sql``;
  const [{ rows }, { rows: categories }] = await Promise.all([
    db.execute<{
      id: string;
      slug: string;
      name: string;
      brand: string;
      category_id: string;
      category: LocalizedText | null;
      description: LocalizedText;
      ingredients: ProductIngredients | null;
      concerns: string[] | null;
      simulation: AdminCatalogProduct["simulation"];
      status: AdminCatalogTab;
      images: { path: string }[];
      variants: string[] | null;
      live_offers: number;
      orders: number;
      review_note: string | null;
      updated_at: Date | string;
    }>(sql`
      select p.id, p.slug, p.name, b.name as brand, p.category_id, c.names as category, p.description, p.ingredients, p.concerns, p.simulation, p.status, p.images,
        (select array_agg(v.label order by v.sort_order, v.label) from product_variants v where v.product_id = p.id) as variants,
        (select count(*)::int from offers o where o.product_id = p.id and o.status = 'live') as live_offers,
        (select count(distinct oi.order_id)::int from order_items oi where oi.product_id = p.id) as orders,
        p.review_note, p.updated_at
      from catalog_products p
      join brands b on b.id = p.brand_id
      left join categories c on c.id = p.category_id
      where p.status = ${tab} ${search}
      order by p.updated_at desc
      limit 200`),
    db.execute<{ id: string; names: LocalizedText }>(sql`select id, names from categories where active order by sort_order, id`),
  ]);
  return {
    categories: categories.map((category) => ({ id: category.id, name: category.names.en ?? category.id })),
    products: rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      brand: row.brand,
      categoryId: row.category_id,
      category: row.category?.en ?? row.category_id,
      description: row.description ?? {},
      ingredients: row.ingredients,
      concerns: row.concerns ?? [],
      simulation: row.simulation,
      status: row.status,
      image: row.images?.[0] ? publicImageUrl(row.images[0].path, "w-200,h-200,c-at_max,q-80") : null,
      variants: row.variants ?? [],
      liveOffers: row.live_offers,
      orders: row.orders,
      reviewNote: row.review_note,
      updatedAt: new Date(row.updated_at).toISOString(),
    })),
  };
}

export const activeCategoryIds = async () =>
  new Set((await db.execute<{ id: string }>(sql`select id from categories where active`)).rows.map((row) => row.id));

export type EditProductResult = { status: "saved" } | { status: "not_found" } | { status: "not_allowed" } | { status: "name_taken"; slug: string };

/** Saves an admin's edit of a published or hidden product. Another product of the brand with the name: `name_taken`. */
export async function editCatalogProduct(adminId: string, productId: string, edit: CatalogEdit): Promise<EditProductResult> {
  const { rows } = await db.execute<{ status: string; brand_id: string }>(sql`select status, brand_id from catalog_products where id = ${productId}::uuid`);
  const product = rows[0];
  if (!product) return { status: "not_found" };
  if (product.status !== "published" && product.status !== "hidden") return { status: "not_allowed" };
  const { rows: same } = await db.execute<{ slug: string }>(sql`
    select slug from catalog_products where brand_id = ${product.brand_id}::uuid and lower(name) = lower(${edit.name}) and id <> ${productId}::uuid`);
  if (same[0]) return { status: "name_taken", slug: same[0].slug };
  await db.execute(sql`
    update catalog_products set name = ${edit.name}, category_id = ${edit.categoryId}, description = ${JSON.stringify(edit.description)}::jsonb,
      ingredients = ${edit.ingredients ? JSON.stringify(edit.ingredients) : null}::jsonb, concerns = ${`{${edit.concerns.join(",")}}`}::text[], simulation = ${edit.simulation}, updated_at = now()
    where id = ${productId}::uuid`);
  await logAdminAction(adminId, "product.edit", { type: "catalog_product", id: productId }, { ...edit, ingredients: edit.ingredients ? { count: edit.ingredients.inci.length, source: edit.ingredients.source } : null });
  return { status: "saved" };
}

export type VisibilityResult = { status: "done"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed" };

/** Hides a published product from buyers (its offers with it) or shows a hidden one again, with a reason. */
export async function setCatalogVisibility(adminId: string, productId: string, action: "hide" | "show", reason: string): Promise<VisibilityResult> {
  const from = action === "hide" ? "published" : "hidden";
  const to = action === "hide" ? "hidden" : "published";
  const { rows } = await db.execute<{ status: string }>(sql`select status from catalog_products where id = ${productId}::uuid`);
  const product = rows[0];
  if (!product) return { status: "not_found" };
  if (product.status === to) return { status: "done", repeat: true };
  if (product.status !== from) return { status: "not_allowed" };
  const { rows: changed } = await db.execute(sql`
    update catalog_products set status = ${to}, updated_at = now() where id = ${productId}::uuid and status = ${from} returning id`);
  if (changed.length === 0) return { status: "done", repeat: true };
  await logAdminAction(adminId, `product.${action}`, { type: "catalog_product", id: productId }, { reason });
  return { status: "done", repeat: false };
}

export type MergeResult =
  | { status: "merged"; offersMoved: number; variantsMoved: number }
  | { status: "not_found" }
  | { status: "same" }
  | { status: "not_allowed" }
  /** These shops sell both products: one of their offers has to go first. */
  | { status: "conflict"; shops: string[] };

/**
 * Merges a duplicate into the product that stays. Sizes are matched by label (case ignored) and the
 * others moved over; offers, order lines, reviews, favorites, products to try, recently viewed, scans, simulations, routines
 * and corrections follow. The duplicate is then hidden, its note saying where it went, never deleted
 * (the audit trail and old orders keep pointing at a row). Refused when a shop sells both.
 */
export async function mergeCatalogProducts(adminId: string, sourceId: string, targetId: string): Promise<MergeResult> {
  if (sourceId === targetId) return { status: "same" };
  const result = await db.transaction(async (tx): Promise<MergeResult & { targetSlug?: string; sourceSlug?: string }> => {
    const { rows: products } = await tx.execute<{ id: string; status: string; slug: string; merged: boolean }>(sql`
      select id, status, slug, coalesce(review_note like 'Merged into %', false) as merged from catalog_products where id in (${sourceId}::uuid, ${targetId}::uuid) order by id for update`);
    const source = products.find((product) => product.id === sourceId);
    const target = products.find((product) => product.id === targetId);
    if (!source || !target) return { status: "not_found" };
    // An already merged duplicate (hidden, its note saying where it went) has nothing left to move.
    if (target.status !== "published" || (source.status !== "published" && source.status !== "hidden") || source.merged) return { status: "not_allowed" };

    const { rows: both } = await tx.execute<{ name: string }>(sql`
      select distinct s.name from offers a join offers b on b.shop_id = a.shop_id join shops s on s.id = a.shop_id
      where a.product_id = ${sourceId}::uuid and b.product_id = ${targetId}::uuid order by s.name`);
    if (both.length > 0) return { status: "conflict", shops: both.map((row) => row.name) };

    // Sizes: the target's size with the same label takes the duplicate's offers; the rest move over.
    const { rows: pairs } = await tx.execute<{ source_variant: string; target_variant: string | null }>(sql`
      select sv.id as source_variant, tv.id as target_variant
      from product_variants sv
      left join product_variants tv on tv.product_id = ${targetId}::uuid and lower(tv.label) = lower(sv.label)
      where sv.product_id = ${sourceId}::uuid`);
    let variantsMoved = 0;
    for (const pair of pairs) {
      if (pair.target_variant) {
        await tx.execute(sql`update offer_variants set variant_id = ${pair.target_variant}::uuid where variant_id = ${pair.source_variant}::uuid`);
      } else {
        await tx.execute(sql`
          update product_variants set product_id = ${targetId}::uuid,
            sort_order = (select coalesce(max(sort_order), 0) + 1 from product_variants where product_id = ${targetId}::uuid)
          where id = ${pair.source_variant}::uuid`);
        variantsMoved++;
      }
    }
    const { rows: offers } = await tx.execute(sql`update offers set product_id = ${targetId}::uuid, updated_at = now() where product_id = ${sourceId}::uuid returning id`);
    await tx.execute(sql`update order_items set product_id = ${targetId}::uuid where product_id = ${sourceId}::uuid`);
    await tx.execute(sql`update reviews set product_id = ${targetId}::uuid where product_id = ${sourceId}::uuid`);
    await tx.execute(sql`update product_corrections set product_id = ${targetId}::uuid where product_id = ${sourceId}::uuid`);
    await tx.execute(sql`update products set catalog_product_id = ${targetId}::uuid where catalog_product_id = ${sourceId}::uuid`);
    await tx.execute(sql`update product_scans set catalog_product_id = ${targetId}::uuid where catalog_product_id = ${sourceId}::uuid`);
    await tx.execute(sql`update simulations set catalog_product_id = ${targetId}::uuid where catalog_product_id = ${sourceId}::uuid`);
    await tx.execute(sql`
      insert into favorites (user_id, product_id, created_at) select user_id, ${targetId}::uuid, created_at from favorites where product_id = ${sourceId}::uuid
      on conflict do nothing`);
    await tx.execute(sql`delete from favorites where product_id = ${sourceId}::uuid`);
    await tx.execute(sql`update routines set catalog_product_id = ${targetId}::uuid where catalog_product_id = ${sourceId}::uuid`);
    await tx.execute(sql`
      insert into products_to_try (user_id, product_id, created_at) select user_id, ${targetId}::uuid, created_at from products_to_try where product_id = ${sourceId}::uuid
      on conflict do nothing`);
    await tx.execute(sql`delete from products_to_try where product_id = ${sourceId}::uuid`);
    await tx.execute(sql`
      insert into recently_viewed (user_id, product_id, viewed_at) select user_id, ${targetId}::uuid, viewed_at from recently_viewed where product_id = ${sourceId}::uuid
      on conflict (user_id, product_id) do update set viewed_at = greatest(recently_viewed.viewed_at, excluded.viewed_at)`);
    await tx.execute(sql`delete from recently_viewed where product_id = ${sourceId}::uuid`);
    await tx.execute(sql`
      update catalog_products set status = 'hidden', review_note = ${`Merged into ${target.slug}`}, reviewed_by = ${adminId}, reviewed_at = now(), updated_at = now()
      where id = ${sourceId}::uuid`);
    await tx.execute(sql`update catalog_products set updated_at = now() where id = ${targetId}::uuid`);
    return { status: "merged", offersMoved: offers.length, variantsMoved, targetSlug: target.slug, sourceSlug: source.slug };
  });
  if (result.status !== "merged") return result;
  await logAdminAction(adminId, "product.merge", { type: "catalog_product", id: sourceId }, { into: targetId, intoSlug: result.targetSlug, offersMoved: result.offersMoved, variantsMoved: result.variantsMoved });
  return { status: "merged", offersMoved: result.offersMoved, variantsMoved: result.variantsMoved };
}
