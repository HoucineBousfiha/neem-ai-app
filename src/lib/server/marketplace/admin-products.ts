// Server-only: the admin dashboard's New products section (PLAN.md 7.2, website, English). A shop's
// listing of a product the catalog didn't have creates it as `pending_review`; an admin checks the
// shared data and decides whether it can be simulated (the AI only proposed it), then publishes it
// (a brand added with it goes live too) or sends it back with a note the shop sees. The shop hears
// about the decision in its inbox.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ProductIngredients } from "@/db/schema";
import { logAdminAction } from "@/lib/server/admin";
import { publicImageUrl } from "@/lib/server/imagekit";
import { recordNotification } from "@/lib/server/notifications";
import type { LocalizedText } from "@/shared/marketplace";

type Simulation = "proposed_yes" | "proposed_no" | "eligible" | "ineligible";

export type PendingProduct = {
  id: string;
  slug: string;
  name: string;
  brand: { name: string; isNew: boolean };
  categoryId: string;
  category: string;
  description: LocalizedText;
  ingredients: ProductIngredients | null;
  /** What the shop says the pack claims, for an admin to check against the photos. */
  benefits: LocalizedText[];
  concerns: string[];
  usage: LocalizedText | null;
  images: { url: string; full: string }[];
  /** What the AI (or the category) proposed: can a buyer simulate it? */
  simulation: Simulation;
  variants: { label: string; price: number; compareAtPrice: number | null; stock: number }[];
  shop: { name: string; slug: string } | null;
  /** The shop's own words on its offer. */
  offerNote: LocalizedText;
  createdAt: string;
  /** Published products that look like this one: a duplicate to send back. */
  similar: { slug: string; name: string; brand: string; similarity: number }[];
};

/** Products waiting for review, oldest first, with what an admin needs to decide. */
export async function pendingProducts(): Promise<PendingProduct[]> {
  const { rows } = await db.execute<{
    id: string;
    slug: string;
    name: string;
    brand_name: string;
    brand_status: "active" | "hidden";
    category_id: string;
    category: LocalizedText | null;
    description: LocalizedText;
    ingredients: ProductIngredients | null;
    benefits: LocalizedText[] | null;
    concerns: string[] | null;
    usage: { text: LocalizedText } | null;
    images: { path: string }[];
    simulation: Simulation;
    created_at: Date | string;
    shop_name: string | null;
    shop_slug: string | null;
    offer_note: LocalizedText | null;
    variants: PendingProduct["variants"] | null;
    similar: PendingProduct["similar"] | null;
  }>(sql`
    select p.id, p.slug, p.name, b.name as brand_name, b.status as brand_status, p.category_id, c.names as category, p.description, p.ingredients, p.benefits, p.concerns, p.usage,
      p.images, p.simulation, p.created_at, s.name as shop_name, s.slug as shop_slug, o.note as offer_note,
      (select json_agg(json_build_object('label', v.label, 'price', ov.price, 'compareAtPrice', ov.compare_at_price, 'stock', ov.stock) order by v.sort_order)
        from product_variants v left join offer_variants ov on ov.variant_id = v.id and ov.offer_id = o.id where v.product_id = p.id) as variants,
      (select json_agg(x) from (
        select q.slug, q.name, qb.name as brand, round(greatest(similarity(lower(qb.name || ' ' || q.name), lower(b.name || ' ' || p.name)),
          word_similarity(lower(p.name), lower(q.name)))::numeric, 2) as similarity
        from catalog_products q join brands qb on qb.id = q.brand_id
        where q.status = 'published' and q.id <> p.id
          and (similarity(lower(qb.name || ' ' || q.name), lower(b.name || ' ' || p.name)) > 0.35 or (q.brand_id = p.brand_id and word_similarity(lower(p.name), lower(q.name)) > 0.5))
        order by 4 desc limit 3) x) as similar
    from catalog_products p
    join brands b on b.id = p.brand_id
    left join categories c on c.id = p.category_id
    left join shops s on s.id = p.created_by_shop_id
    left join offers o on o.product_id = p.id and o.shop_id = p.created_by_shop_id
    where p.status = 'pending_review'
    order by p.created_at asc
    limit 100`);
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: { name: row.brand_name, isNew: row.brand_status === "hidden" },
    categoryId: row.category_id,
    category: row.category?.en ?? "",
    description: row.description ?? {},
    ingredients: row.ingredients,
    benefits: row.benefits ?? [],
    concerns: row.concerns ?? [],
    usage: row.usage?.text ?? null,
    images: (row.images ?? []).map((image) => ({ url: publicImageUrl(image.path, "w-600,q-80"), full: publicImageUrl(image.path) })),
    simulation: row.simulation,
    variants: row.variants ?? [],
    shop: row.shop_name && row.shop_slug ? { name: row.shop_name, slug: row.shop_slug } : null,
    offerNote: row.offer_note ?? {},
    createdAt: new Date(row.created_at).toISOString(),
    similar: (row.similar ?? []).map((item) => ({ ...item, similarity: Number(item.similarity) })),
  }));
}

export type ReviewProductResult = { status: "done"; repeat: boolean } | { status: "not_found" } | { status: "not_allowed" };

/**
 * Publishes a product with the admin's Simulate decision, or sends it back with a note the shop
 * sees. Publishing makes a brand added with the product visible. The same decision twice is a success.
 */
export async function reviewProduct(
  adminId: string,
  productId: string,
  decision: { status: "published"; simulation: "eligible" | "ineligible" } | { status: "rejected"; note: string },
): Promise<ReviewProductResult> {
  const result = await db.transaction(async (tx): Promise<ReviewProductResult & { shopId?: string | null; name?: string; slug?: string }> => {
    const { rows } = await tx.execute<{ status: string; brand_id: string; created_by_shop_id: string | null; name: string; slug: string }>(sql`
      select status, brand_id, created_by_shop_id, name, slug from catalog_products where id = ${productId}::uuid for update`);
    const product = rows[0];
    if (!product) return { status: "not_found" };
    if (product.status === decision.status) return { status: "done", repeat: true };
    if (product.status !== "pending_review") return { status: "not_allowed" };
    if (decision.status === "published") {
      await tx.execute(sql`
        update catalog_products set status = 'published', simulation = ${decision.simulation}, review_note = null, reviewed_by = ${adminId}, reviewed_at = now(), updated_at = now()
        where id = ${productId}::uuid`);
      await tx.execute(sql`update brands set status = 'active' where id = ${product.brand_id}::uuid and status = 'hidden'`);
    } else {
      await tx.execute(sql`
        update catalog_products set status = 'rejected', review_note = ${decision.note}, reviewed_by = ${adminId}, reviewed_at = now(), updated_at = now()
        where id = ${productId}::uuid`);
    }
    return { status: "done", repeat: false, shopId: product.created_by_shop_id, name: product.name, slug: product.slug };
  });
  if (result.status === "done" && !result.repeat) {
    await logAdminAction(adminId, decision.status === "published" ? "product.publish" : "product.reject", { type: "catalog_product", id: productId }, { ...decision });
    if (result.shopId) {
      const { rows } = await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${result.shopId}::uuid`);
      for (const row of rows) {
        await recordNotification(row.user_id, `product-review:${productId}:${decision.status}`, {
          kind: "product_review",
          status: decision.status,
          productName: result.name!,
          slug: result.slug!,
        });
      }
    }
  }
  return result.status === "done" ? { status: "done", repeat: result.repeat } : { status: result.status };
}
