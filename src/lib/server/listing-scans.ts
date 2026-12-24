// Server-only: Simulate on a listing (PLAN.md 7.2). A marketplace product becomes the simulation's
// product without the camera or a label reading: its scan is made from the catalog's reviewed
// facts (brand, name, category, ingredients with their source, benefits as the claims). Nothing is
// invented: what the catalog doesn't hold stays empty, as with a product typed in by hand. The
// relevance to the user's skin is then worked out from those ingredients, like any scan.

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { productScans, type ProductScan } from "@/db/schema";
import type { ProductCategory, ProductExtraction } from "@/lib/product-analysis";
import { trackEvent } from "@/lib/server/events";
import type { Locale } from "@/lib/server/simulation-prompts";
import { type LocalizedText, pickLocalized } from "@/shared/marketplace";

// The marketplace's categories, as the simulation engine names product types.
const CATEGORY_OF: Record<string, ProductCategory> = {
  cleansers: "cleanser",
  toners: "toner",
  serums: "serum",
  moisturisers: "moisturizer",
  sunscreen: "sunscreen",
  exfoliants: "exfoliant",
  masks: "mask",
  "eye-care": "eye_cream",
  treatments: "spot_treatment",
};

export type ListingScanResult = { scan: ProductScan } | { error: "not_found" | "not_simulatable" };

/**
 * The scan for simulating `slug`. `requestId` makes it idempotent: the same request returns the
 * scan it already made. Only published products confirmed for simulation can be simulated.
 */
export async function createListingScan(userId: string, input: { requestId: string; slug: string; locale: Locale }): Promise<ListingScanResult> {
  const [existing] = await db
    .select()
    .from(productScans)
    .where(and(eq(productScans.userId, userId), eq(productScans.requestId, input.requestId)));
  if (existing) return { scan: existing };

  const { rows } = await db.execute<{
    id: string;
    name: string;
    brand: string;
    category_id: string;
    ingredients: { inci: string[]; source: string } | null;
    benefits: LocalizedText[];
    images: { path: string }[];
    status: string;
    simulation: string;
  }>(sql`
    select p.id, p.name, b.name as brand, p.category_id, p.ingredients, p.benefits, p.images, p.status, p.simulation
    from catalog_products p join brands b on b.id = p.brand_id
    where p.slug = ${input.slug}`);
  const product = rows[0];
  if (!product || product.status !== "published") return { error: "not_found" };
  if (product.simulation !== "eligible") return { error: "not_simulatable" };

  const ingredients = product.ingredients?.inci ?? [];
  const claims = product.benefits.map((benefit) => pickLocalized(benefit, input.locale)).filter((claim) => claim.length > 0);
  const extraction: ProductExtraction = {
    status: "identified",
    brand: product.brand,
    name: product.name,
    category: CATEGORY_OF[product.category_id] ?? "other",
    size: null,
    ingredients,
    // Only what a label states counts as an active; the catalog doesn't mark them, so none are claimed.
    actives: [],
    claims,
    confidence: "high",
    source: "catalog",
    usage: null,
  };

  const [row] = await db
    .insert(productScans)
    .values({
      userId,
      requestId: input.requestId,
      frontImagePath: product.images[0]?.path ?? null,
      status: "identified",
      extraction,
      // Reviewed by Neem before it was published.
      verified: true,
      catalogProductId: product.id,
    })
    .onConflictDoNothing({ target: [productScans.userId, productScans.requestId] })
    .returning();
  if (!row) {
    // A concurrent request with the same id made it first.
    const [made] = await db
      .select()
      .from(productScans)
      .where(and(eq(productScans.userId, userId), eq(productScans.requestId, input.requestId)));
    return { scan: made! };
  }
  await trackEvent(userId, "listing_simulated", { slug: input.slug }, `listing_simulated:${row.id}`);
  return { scan: row };
}
