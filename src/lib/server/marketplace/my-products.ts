// Server-only: a shop's products (seller listing, PLAN.md 7.2). A shop sells a catalog product with
// its own offer (price and stock per size), live at once; a product the catalog doesn't have yet is
// added by the shop and waits for an admin's review (only that shop sees it until then). Members of
// the shop (owner and staff) list; a suspended shop can't.

import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { inngest, productProposalRequested } from "@/inngest/client";
import { downloadImage, signedOriginalUrl, uploadPublicFile } from "@/lib/server/imagekit";
import { ownedUpload } from "@/lib/server/product-scans";
import {
  type CleanNewProductForm,
  type CleanOfferForm,
  type ListingPromotion,
  type ListingState,
  listingState,
  type LocalizedText,
  parseVariantSize,
  proposedSimulation,
  type ShopStatus,
  slugify,
  slugWithSuffix,
} from "@/shared/marketplace";

import { offerPromotion } from "./promotion-sql";

type ProductStatus = "pending_review" | "published" | "rejected" | "hidden";
type OfferStatus = "live" | "paused" | "hidden";

type MemberShop = { id: string; status: ShopStatus };

/** The shop the account works for, or null. */
export async function memberShop(userId: string): Promise<MemberShop | null> {
  const { rows } = await db.execute<MemberShop>(sql`
    select s.id, s.status from shop_members m join shops s on s.id = m.shop_id where m.user_id = ${userId} limit 1`);
  return rows[0] ?? null;
}

export type MyListing = {
  slug: string;
  name: string;
  brand: string;
  imagePath: string | null;
  icon: string | null;
  state: ListingState;
  /** The lowest price among the sizes on sale (centimes), null when none is. */
  fromPrice: number | null;
  /** Units the shop can still sell (stock minus what open orders hold), across its sizes. */
  available: number;
  sizes: number;
  /** Why an admin refused the product, when it was. */
  reviewNote: string | null;
  /** The promotion it is in, or the next one. `fromPrice` is without it. */
  promotion: ListingPromotion | null;
};

export type MyProducts = { shopStatus: ShopStatus; listings: MyListing[] };

/** The shop's listings, newest change first; null when the account runs no shop. */
export async function readMyProducts(userId: string): Promise<MyProducts | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const { rows } = await db.execute<{
    slug: string;
    name: string;
    brand: string;
    images: { path: string }[];
    icon: string | null;
    product_status: ProductStatus;
    offer_status: OfferStatus;
    review_note: string | null;
    from_price: number | null;
    available: number;
    sizes: number;
    promotion: ListingPromotion | null;
  }>(sql`
    select p.slug, p.name, b.name as brand, p.images, c.icon, p.status as product_status, o.status as offer_status,
      case when p.status = 'rejected' then p.review_note end as review_note,
      (select min(ov.price) from offer_variants ov where ov.offer_id = o.id and ov.active)::int as from_price,
      coalesce((select sum(ov.stock - ov.reserved) from offer_variants ov where ov.offer_id = o.id and ov.active), 0)::int as available,
      (select count(*) from offer_variants ov where ov.offer_id = o.id and ov.active)::int as sizes,
      ${offerPromotion(sql`o.id`)} as promotion
    from offers o
    join catalog_products p on p.id = o.product_id
    join brands b on b.id = p.brand_id
    join categories c on c.id = p.category_id
    where o.shop_id = ${shop.id}::uuid
    order by o.updated_at desc`);
  return {
    shopStatus: shop.status,
    listings: rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      brand: row.brand,
      imagePath: row.images[0]?.path ?? null,
      icon: row.icon,
      state: listingState({ productStatus: row.product_status, offerStatus: row.offer_status, shopApproved: shop.status === "approved", available: row.available }),
      fromPrice: row.from_price,
      available: row.available,
      sizes: row.sizes,
      reviewNote: row.review_note,
      promotion: row.promotion,
    })),
  };
}

export type CatalogMatch = { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null; sizes: string[]; listed: boolean; inReview: boolean };
export type BrandMatch = { id: string; name: string };
export type CatalogMatches = { products: CatalogMatch[]; brands: BrandMatch[] };

const MAX_MATCHES = 12;

/**
 * "Is it one of these?": catalog products whose name or brand looks like what the seller typed
 * (published ones, and the shop's own still in review), with whether the shop already sells each,
 * plus matching brands for the new-product form. Same matching as the buyers' search.
 */
export async function matchCatalog(userId: string, query: string): Promise<CatalogMatches | null> {
  const shop = await memberShop(userId);
  if (!shop) return null;
  const q = query.trim().slice(0, 80);
  if (q.length === 0) return { products: [], brands: [] };
  const [products, brands] = await Promise.all([
    db.execute<{ slug: string; name: string; brand: string; images: { path: string }[]; icon: string | null; sizes: string[] | null; listed: boolean; in_review: boolean }>(sql`
      with qry as (select catalog_search_normalize(${q}) as t)
      select p.slug, p.name, b.name as brand, p.images, c.icon,
        (select array_agg(v.label order by v.sort_order) from product_variants v where v.product_id = p.id and v.active) as sizes,
        exists (select 1 from offers o where o.product_id = p.id and o.shop_id = ${shop.id}::uuid) as listed,
        p.status = 'pending_review' as in_review
      from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id, qry
      where (p.status = 'published' or (p.status = 'pending_review' and p.created_by_shop_id = ${shop.id}::uuid))
        and (catalog_search_normalize(p.name) like '%' || qry.t || '%'
          or catalog_search_normalize(b.name || ' ' || p.name) like '%' || qry.t || '%'
          or qry.t <% p.search_text)
      order by (catalog_search_normalize(p.name) like qry.t || '%') desc, word_similarity(qry.t, p.search_text) desc, p.name
      limit ${MAX_MATCHES}`),
    db.execute<BrandMatch>(sql`
      with qry as (select catalog_search_normalize(${q}) as t)
      select b.id, b.name from brands b, qry
      where b.status = 'active' and catalog_search_normalize(b.name) like '%' || qry.t || '%'
      order by (catalog_search_normalize(b.name) like qry.t || '%') desc, b.name
      limit 6`),
  ]);
  return {
    products: products.rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      brand: row.brand,
      imagePath: row.images[0]?.path ?? null,
      icon: row.icon,
      sizes: row.sizes ?? [],
      listed: row.listed,
      inReview: row.in_review,
    })),
    brands: brands.rows,
  };
}

export type OfferDraft = {
  product: { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null; status: ProductStatus; variants: { id: string; label: string }[] };
  offer: {
    status: OfferStatus;
    note: LocalizedText;
    variants: { variantId: string; price: number; compareAtPrice: number | null; stock: number; reserved: number; active: boolean }[];
    promotion: ListingPromotion | null;
  } | null;
  shopStatus: ShopStatus;
  /** The shop's suggested correction to this product waiting for Neem (marketplace/corrections.ts). */
  correctionOpen: boolean;
};

type ProductRow = { id: string; slug: string; name: string; brand: string; images: { path: string }[]; icon: string | null; status: ProductStatus };

/** A product the shop can sell: published, or its own in review. */
async function sellableProduct(shopId: string, slug: string) {
  const { rows } = await db.execute<ProductRow>(sql`
    select p.id, p.slug, p.name, b.name as brand, p.images, c.icon, p.status
    from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id
    where p.slug = ${slug} and (p.status = 'published' or (p.created_by_shop_id = ${shopId}::uuid and p.status <> 'hidden'))`);
  return rows[0] ?? null;
}

/** A product with the shop's offer on it (null before the shop sells it); null when it can't sell it. */
export async function readOfferDraft(userId: string, slug: string): Promise<OfferDraft | "no_shop" | null> {
  const shop = await memberShop(userId);
  if (!shop) return "no_shop";
  const product = await sellableProduct(shop.id, slug);
  // A product the shop already sells stays readable even if it was hidden later.
  if (!product) return null;
  const [variants, offer, correction] = await Promise.all([
    db.execute<{ id: string; label: string }>(sql`
      select id, label from product_variants where product_id = ${product.id}::uuid and active order by sort_order, label`),
    db.execute<{ id: string; status: OfferStatus; note: LocalizedText; promotion: ListingPromotion | null }>(sql`
      select o.id, o.status, o.note, ${offerPromotion(sql`o.id`)} as promotion from offers o where o.shop_id = ${shop.id}::uuid and o.product_id = ${product.id}::uuid`),
    db.execute(sql`select 1 from product_corrections where shop_id = ${shop.id}::uuid and product_id = ${product.id}::uuid and status = 'open' limit 1`),
  ]);
  const current = offer.rows[0];
  const lines = current
    ? await db.execute<{ variant_id: string; price: number; compare_at_price: number | null; stock: number; reserved: number; active: boolean }>(sql`
        select variant_id, price, compare_at_price, stock, reserved, active from offer_variants where offer_id = ${current.id}::uuid`)
    : null;
  return {
    product: { slug: product.slug, name: product.name, brand: product.brand, imagePath: product.images[0]?.path ?? null, icon: product.icon, status: product.status, variants: variants.rows },
    offer: current
      ? {
          status: current.status,
          note: current.note ?? {},
          variants: lines!.rows.map((line) => ({
            variantId: line.variant_id,
            price: line.price,
            compareAtPrice: line.compare_at_price,
            stock: line.stock,
            reserved: line.reserved,
            active: line.active,
          })),
          promotion: current.promotion,
        }
      : null,
    shopStatus: shop.status,
    correctionOpen: correction.rows.length > 0,
  };
}

export type SaveOfferResult = { status: "saved" } | { status: "no_shop" | "suspended" | "not_found" | "hidden" | "invalid_variant" };

/**
 * Creates or updates the shop's offer on a product in one transaction: the sizes it sells get their
 * price and stock (never below what open orders hold), the others are taken off sale (kept, since
 * past orders point at them). Saving the same offer twice changes nothing, so retries are safe.
 */
export async function saveOffer(userId: string, slug: string, form: CleanOfferForm, locale: keyof LocalizedText): Promise<SaveOfferResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "no_shop" };
  if (shop.status === "suspended") return { status: "suspended" };
  const product = await sellableProduct(shop.id, slug);
  if (!product) return { status: "not_found" };
  const variants = await db.execute<{ id: string }>(sql`select id from product_variants where product_id = ${product.id}::uuid and active`);
  const known = new Set(variants.rows.map((row) => row.id));
  if (form.variants.some((variant) => !known.has(variant.variantId))) return { status: "invalid_variant" };

  return db.transaction(async (tx) => {
    const existing = await tx.execute<{ id: string; status: OfferStatus; note: LocalizedText }>(sql`
      select id, status, note from offers where shop_id = ${shop.id}::uuid and product_id = ${product.id}::uuid for update`);
    // An offer an admin hid stays hidden whatever the shop sends.
    if (existing.rows[0]?.status === "hidden") return { status: "hidden" } as const;
    const note: LocalizedText = { ...(existing.rows[0]?.note ?? {}), [locale]: form.note || undefined };
    const { rows } = await tx.execute<{ id: string }>(sql`
      insert into offers (shop_id, product_id, status, note)
      values (${shop.id}::uuid, ${product.id}::uuid, ${form.status}, ${JSON.stringify(note)}::jsonb)
      on conflict (shop_id, product_id) do update set status = excluded.status, note = excluded.note, updated_at = now()
      returning id`);
    const offerId = rows[0]!.id;
    for (const line of form.variants) {
      await tx.execute(sql`
        insert into offer_variants (offer_id, variant_id, price, compare_at_price, stock, active)
        values (${offerId}::uuid, ${line.variantId}::uuid, ${line.price}, ${line.compareAtPrice}, ${line.stock}, true)
        on conflict (offer_id, variant_id) do update set price = excluded.price, compare_at_price = excluded.compare_at_price,
          stock = greatest(excluded.stock, offer_variants.reserved), active = true, updated_at = now()`);
    }
    const sold = form.variants.map((line) => line.variantId);
    await tx.execute(sql`
      update offer_variants set active = false, updated_at = now()
      where offer_id = ${offerId}::uuid and active and not (variant_id = any(${`{${sold.join(",")}}`}::uuid[]))`);
    return { status: "saved" } as const;
  });
}

/** The categories a new product can take. */
export async function activeCategoryIds(): Promise<Set<string>> {
  const { rows } = await db.execute<{ id: string }>(sql`select id from categories where active`);
  return new Set(rows.map((row) => row.id));
}

export type CreateProductResult =
  | { status: "created"; slug: string }
  | { status: "exists"; slug: string }
  | { status: "no_shop" | "suspended" | "photo" | "brand" | "category" };

const CATALOG_FOLDER = "neem/catalog/products";

/**
 * Adds a product the catalog doesn't have, with the shop's offer on it, waiting for an admin's review
 * (PLAN.md 7.2). The photos the seller uploaded (private, in their folder) are checked and published
 * to the catalog folder; a brand the catalog doesn't know is added hidden until an admin confirms it.
 * The simulatable flag starts as the category's guess and the AI refines it in the background; an
 * admin decides. A product the same brand already has under that name is "exists" (the seller sells
 * that one instead), except the shop's own: a retry of the same send gets the same product.
 */
export async function createProduct(userId: string, form: CleanNewProductForm, locale: keyof LocalizedText): Promise<CreateProductResult> {
  const shop = await memberShop(userId);
  if (!shop) return { status: "no_shop" };
  if (shop.status === "suspended") return { status: "suspended" };

  const category = await db.execute<{ id: string }>(sql`select id from categories where id = ${form.categoryId} and active`);
  if (!category.rows[0]) return { status: "category" };

  let brandId = form.brandId;
  if (brandId) {
    const brand = await db.execute<{ id: string }>(sql`select id from brands where id = ${brandId}::uuid and status = 'active'`);
    if (!brand.rows[0]) return { status: "brand" };
  } else {
    const known = await db.execute<{ id: string }>(sql`select id from brands where lower(name) = lower(${form.brandName}) limit 1`);
    brandId = known.rows[0]?.id ?? null;
  }

  if (brandId) {
    const same = await db.execute<{ slug: string; created_by_shop_id: string | null }>(sql`
      select slug, created_by_shop_id from catalog_products where brand_id = ${brandId}::uuid and lower(name) = lower(${form.name})`);
    const found = same.rows[0];
    if (found) return found.created_by_shop_id === shop.id ? { status: "created", slug: found.slug } : { status: "exists", slug: found.slug };
  }

  // Photos first, outside the transaction: each is checked to be the seller's own upload.
  const paths: string[] = [];
  for (const fileId of form.photos) {
    const path = await ownedUpload(userId, fileId);
    if (!path) return { status: "photo" };
    paths.push(path);
  }
  const productId = randomUUID();
  const images = await Promise.all(
    paths.map(async (path, index) => {
      const bytes = await downloadImage(signedOriginalUrl(path, "w-1600,c-at_max,q-85,f-jpg"));
      return { path: await uploadPublicFile(`${CATALOG_FOLDER}/${productId}/${index + 1}.jpg`, bytes) };
    }),
  );

  const description: LocalizedText = form.description ? { [locale]: form.description } : {};
  const ingredients = form.ingredients.length > 0 ? { inci: form.ingredients, source: "seller" } : null;
  const benefits: LocalizedText[] = form.benefits.map((benefit) => ({ [locale]: benefit }));
  const usage = form.usage ? { text: { [locale]: form.usage }, source: "seller" } : null;
  const note: LocalizedText = form.note ? { [locale]: form.note } : {};

  const slug = await db.transaction(async (tx) => {
    let brand = brandId;
    let brandName = form.brandName;
    if (!brand) {
      const { rows } = await tx.execute<{ id: string }>(sql`
        insert into brands (slug, name, status) values (gen_random_uuid()::text, ${form.brandName}, 'hidden') returning id`);
      brand = rows[0]!.id;
      await tx.execute(sql`update brands set slug = ${slugWithSuffix(slugify(form.brandName, 40), brand.slice(0, 6))} where id = ${brand}::uuid`);
    } else {
      const { rows } = await tx.execute<{ name: string }>(sql`select name from brands where id = ${brand}::uuid`);
      brandName = rows[0]!.name;
    }
    const productSlug = slugWithSuffix(slugify(`${brandName} ${form.name}`, 70), productId.slice(0, 6));
    await tx.execute(sql`
      insert into catalog_products (id, slug, brand_id, name, category_id, description, ingredients, benefits, concerns, usage, images, status, simulation, created_by_shop_id)
      values (${productId}::uuid, ${productSlug}, ${brand}::uuid, ${form.name}, ${form.categoryId}, ${JSON.stringify(description)}::jsonb,
        ${ingredients ? JSON.stringify(ingredients) : null}::jsonb, ${JSON.stringify(benefits)}::jsonb, ${`{${form.concerns.join(",")}}`}::text[],
        ${usage ? JSON.stringify(usage) : null}::jsonb, ${JSON.stringify(images)}::jsonb, 'pending_review',
        ${proposedSimulation(form.categoryId)}, ${shop.id}::uuid)`);
    const { rows: offer } = await tx.execute<{ id: string }>(sql`
      insert into offers (shop_id, product_id, status, note) values (${shop.id}::uuid, ${productId}::uuid, 'live', ${JSON.stringify(note)}::jsonb) returning id`);
    for (const [index, variant] of form.variants.entries()) {
      const size = parseVariantSize(variant.label);
      const { rows: created } = await tx.execute<{ id: string }>(sql`
        insert into product_variants (product_id, label, size_value, size_unit, sort_order)
        values (${productId}::uuid, ${variant.label}, ${size.value}, ${size.unit}, ${index}) returning id`);
      await tx.execute(sql`
        insert into offer_variants (offer_id, variant_id, price, compare_at_price, stock)
        values (${offer[0]!.id}::uuid, ${created[0]!.id}::uuid, ${variant.price}, ${variant.compareAtPrice}, ${variant.stock})`);
    }
    return productSlug;
  });

  try {
    await inngest.send(productProposalRequested.create({ productId }));
  } catch {
    // The category's guess stands; an admin decides anyway.
  }
  return { status: "created", slug };
}
