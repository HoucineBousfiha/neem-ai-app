// Server-only: shops' suggested corrections to catalog products (PLAN.md 7.2: sellers suggest,
// admins apply). Any member of a shop can suggest a fix to a published product's name, category,
// description (in their language) or ingredients, or describe something else; one open suggestion
// per shop and product, sending again replaces it. Admins apply it (in the dashboard's Catalog
// section) or dismiss it with a note; the shop's team hears about either in the inbox.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ProductIngredients } from "@/db/schema";
import { logAdminAction } from "@/lib/server/admin";
import { publicImageUrl } from "@/lib/server/imagekit";
import { recordNotification } from "@/lib/server/notifications";
import { checkCorrectionForm, type CorrectionChanges, type CorrectionField, type CorrectionProblems, isCorrectionField, type LocalizedText, MAX_OPEN_CORRECTIONS, type MarketLocale } from "@/shared/marketplace";

import { memberShop } from "./my-products";

export type CorrectionDraft = {
  product: { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null; categoryId: string; description: LocalizedText; ingredients: string[] };
  /** The shop's suggestion waiting for Neem, if any (sending again replaces it). */
  open: { sentAt: string } | null;
};

type ProductRow = { id: string; slug: string; name: string; brand: string; images: { path: string }[]; icon: string | null; category_id: string; description: LocalizedText; ingredients: ProductIngredients | null };

async function publishedProduct(slug: string) {
  const { rows } = await db.execute<ProductRow>(sql`
    select p.id, p.slug, p.name, b.name as brand, p.images, c.icon, p.category_id, p.description, p.ingredients
    from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id
    where p.slug = ${slug} and p.status = 'published'`);
  return rows[0] ?? null;
}

/** What a published product says now, to suggest a fix to it; null when it isn't published. */
export async function correctionDraft(userId: string, slug: string): Promise<CorrectionDraft | "no_shop" | null> {
  const shop = await memberShop(userId);
  if (!shop) return "no_shop";
  const product = await publishedProduct(slug);
  if (!product) return null;
  const { rows } = await db.execute<{ created_at: Date | string }>(sql`
    select created_at from product_corrections where product_id = ${product.id}::uuid and shop_id = ${shop.id}::uuid and status = 'open' limit 1`);
  return {
    product: {
      slug: product.slug,
      name: product.name,
      brand: product.brand,
      imagePath: product.images?.[0]?.path ?? null,
      icon: product.icon,
      categoryId: product.category_id,
      description: product.description ?? {},
      ingredients: product.ingredients?.inci ?? [],
    },
    open: rows[0] ? { sentAt: new Date(rows[0].created_at).toISOString() } : null,
  };
}

export type SubmitCorrectionResult = { status: "sent" } | { status: "no_shop" } | { status: "not_found" } | { status: "too_many" } | { status: "invalid"; problems: CorrectionProblems };

/** Reads `{ fields, name, categoryId, description, ingredients, note }` as the app's form sends it. */
export async function submitCorrection(userId: string, slug: string, body: Record<string, unknown>, locale: MarketLocale): Promise<SubmitCorrectionResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "no_shop" };
  const product = await publishedProduct(slug);
  if (!product) return { status: "not_found" };
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
  const fields = Array.isArray(body.fields) ? (body.fields.filter(isCorrectionField) as CorrectionField[]) : [];
  const { rows: categories } = await db.execute<{ id: string }>(sql`select id from categories where active`);
  const { problems, clean } = checkCorrectionForm(
    { fields, name: text(body.name, 400), categoryId: text(body.categoryId, 80), description: text(body.description, 4000), ingredients: text(body.ingredients, 8000), note: text(body.note, 2000) },
    locale,
    new Set(categories.map((category) => category.id)),
    { name: product.name, categoryId: product.category_id, description: product.description?.[locale] ?? "", ingredients: product.ingredients?.inci ?? [] },
  );
  if (!clean) return { status: "invalid", problems };

  return db.transaction(async (tx): Promise<SubmitCorrectionResult> => {
    // One open suggestion per shop and product: a new one replaces it (and goes to the back of the queue).
    const { rows: replaced } = await tx.execute(sql`
      update product_corrections set changes = ${JSON.stringify({ ...clean.changes, fields })}::jsonb, note = ${clean.note}, user_id = ${userId}, created_at = now()
      where product_id = ${product.id}::uuid and shop_id = ${shop.id}::uuid and status = 'open' returning id`);
    if (replaced.length > 0) return { status: "sent" };
    const { rows: open } = await tx.execute<{ count: number }>(sql`select count(*)::int as count from product_corrections where shop_id = ${shop.id}::uuid and status = 'open'`);
    if ((open[0]?.count ?? 0) >= MAX_OPEN_CORRECTIONS) return { status: "too_many" };
    await tx.execute(sql`
      insert into product_corrections (product_id, shop_id, user_id, changes, note)
      values (${product.id}::uuid, ${shop.id}::uuid, ${userId}, ${JSON.stringify({ ...clean.changes, fields })}::jsonb, ${clean.note})`);
    return { status: "sent" };
  });
}

export type AdminCorrection = {
  id: string;
  product: { id: string; slug: string; name: string; brand: string; image: string | null; status: string };
  shop: { slug: string; name: string };
  sentAt: string;
  fields: CorrectionField[];
  note: string | null;
  /** Each change next to what the product says now. */
  changes: {
    name?: { now: string; proposed: string };
    category?: { now: string; proposed: string };
    description?: { locale: string; now: string | null; proposed: string };
    ingredients?: { now: string[]; proposed: string[] };
  };
};

/** Open suggestions, oldest first. */
export async function adminCorrections(): Promise<AdminCorrection[]> {
  const { rows } = await db.execute<{
    id: string;
    product_id: string;
    slug: string;
    name: string;
    brand: string;
    images: { path: string }[];
    status: string;
    category_id: string;
    description: LocalizedText;
    ingredients: ProductIngredients | null;
    shop_slug: string;
    shop_name: string;
    created_at: Date | string;
    changes: CorrectionChanges & { fields?: CorrectionField[] };
    note: string | null;
  }>(sql`
    select r.id, p.id as product_id, p.slug, p.name, b.name as brand, p.images, p.status, p.category_id, p.description, p.ingredients,
      s.slug as shop_slug, s.name as shop_name, r.created_at, r.changes, r.note
    from product_corrections r
    join catalog_products p on p.id = r.product_id
    join brands b on b.id = p.brand_id
    join shops s on s.id = r.shop_id
    where r.status = 'open'
    order by r.created_at asc
    limit 100`);
  const { rows: categories } = await db.execute<{ id: string; names: LocalizedText }>(sql`select id, names from categories`);
  const categoryName = (id: string) => categories.find((category) => category.id === id)?.names.en ?? id;
  return rows.map((row) => {
    const changes: AdminCorrection["changes"] = {};
    if (row.changes.name) changes.name = { now: row.name, proposed: row.changes.name };
    if (row.changes.categoryId) changes.category = { now: categoryName(row.category_id), proposed: categoryName(row.changes.categoryId) };
    if (row.changes.description) {
      const [locale, proposed] = Object.entries(row.changes.description)[0] ?? ["", ""];
      changes.description = { locale, now: row.description?.[locale as MarketLocale] ?? null, proposed: proposed ?? "" };
    }
    if (row.changes.ingredients) changes.ingredients = { now: row.ingredients?.inci ?? [], proposed: row.changes.ingredients };
    return {
      id: row.id,
      product: { id: row.product_id, slug: row.slug, name: row.name, brand: row.brand, image: row.images?.[0] ? publicImageUrl(row.images[0].path, "w-200,h-200,c-at_max,q-80") : null, status: row.status },
      shop: { slug: row.shop_slug, name: row.shop_name },
      sentAt: new Date(row.created_at).toISOString(),
      fields: row.changes.fields ?? [],
      note: row.note,
      changes,
    };
  });
}

export type ResolveCorrectionResult = { status: "done"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed" } | { status: "name_taken"; slug: string };

/**
 * Applies a suggestion to the product (a description joins the product's other languages; the
 * ingredients become "typed by a shop") or dismisses it with a note the shop sees. Deciding the
 * same way twice is a success.
 */
export async function resolveCorrection(adminId: string, correctionId: string, decision: { action: "apply" } | { action: "dismiss"; note: string }): Promise<ResolveCorrectionResult> {
  const result = await db.transaction(async (tx): Promise<ResolveCorrectionResult & { shopId?: string; productName?: string; slug?: string; productId?: string }> => {
    const { rows } = await tx.execute<{ status: string; product_id: string; shop_id: string; changes: CorrectionChanges }>(sql`
      select status, product_id, shop_id, changes from product_corrections where id = ${correctionId}::uuid for update`);
    const correction = rows[0];
    if (!correction) return { status: "not_found" };
    const target = decision.action === "apply" ? "applied" : "dismissed";
    if (correction.status === target) return { status: "done", repeat: true };
    if (correction.status !== "open") return { status: "not_allowed" };
    const { rows: products } = await tx.execute<{ name: string; slug: string; status: string; brand_id: string }>(sql`
      select name, slug, status, brand_id from catalog_products where id = ${correction.product_id}::uuid for update`);
    const product = products[0]!;

    if (decision.action === "apply") {
      if (product.status !== "published" && product.status !== "hidden") return { status: "not_allowed" };
      const changes = correction.changes;
      if (changes.name) {
        const { rows: same } = await tx.execute<{ slug: string }>(sql`
          select slug from catalog_products where brand_id = ${product.brand_id}::uuid and lower(name) = lower(${changes.name}) and id <> ${correction.product_id}::uuid`);
        if (same[0]) return { status: "name_taken", slug: same[0].slug };
      }
      if (changes.categoryId) {
        const { rows: active } = await tx.execute(sql`select 1 from categories where id = ${changes.categoryId} and active`);
        if (active.length === 0) return { status: "not_allowed" };
      }
      await tx.execute(sql`
        update catalog_products set
          name = coalesce(${changes.name ?? null}, name),
          category_id = coalesce(${changes.categoryId ?? null}, category_id),
          description = description || ${JSON.stringify(changes.description ?? {})}::jsonb,
          ingredients = ${changes.ingredients ? sql`${JSON.stringify({ inci: changes.ingredients, source: "seller" })}::jsonb` : sql`ingredients`},
          updated_at = now()
        where id = ${correction.product_id}::uuid`);
    }
    await tx.execute(sql`update product_corrections set status = ${target}, resolved_at = now() where id = ${correctionId}::uuid`);
    return { status: "done", repeat: false, shopId: correction.shop_id, productName: decision.action === "apply" ? (correction.changes.name ?? product.name) : product.name, slug: product.slug, productId: correction.product_id };
  });
  if (result.status !== "done" || result.repeat) return result.status === "done" ? { status: "done", repeat: true } : result;

  const note = decision.action === "dismiss" ? decision.note : null;
  await logAdminAction(adminId, `correction.${decision.action}`, { type: "product_correction", id: correctionId }, { productId: result.productId, ...(note ? { note } : {}) });
  const { rows: members } = await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${result.shopId!}::uuid`);
  for (const member of members) {
    await recordNotification(member.user_id, `product-correction:${correctionId}`, {
      kind: "product_correction",
      status: decision.action === "apply" ? "applied" : "dismissed",
      productName: result.productName!,
      slug: result.slug!,
      note,
    });
  }
  return { status: "done", repeat: false };
}
