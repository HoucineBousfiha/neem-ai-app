import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { categories, cities } from "@/db/schema";
import { keptPage } from "@/lib/server/kept-pages";
import { shopsDeliveringTo } from "@/lib/server/marketplace/catalog";
import type { LocalizedText } from "@/shared/marketplace";

export type MarketplaceMetaResponse = {
  /** In display order (biggest first); `region` lets a town Neem doesn't list fall back to its region's main city. */
  cities: { id: string; names: LocalizedText; region: string | null; /** How many shops with something on sale deliver there. */ shops: number }[];
  categories: { id: string; parentId: string | null; names: LocalizedText; icon: string | null; skincare: boolean }[];
};

/**
 * The marketplace's reference lists: cities (Home's city picker, checkout, a shop's delivery zones)
 * and categories, in display order. Public (guests browse too) and the same for everyone, so it is
 * cached at the edge; only a city's number of shops moves, slowly.
 */
export function GET(request: Request) {
  return keptPage(request, { key: "meta", read: readMeta, headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" }, freshMs: 60_000 });
}

async function readMeta(): Promise<MarketplaceMetaResponse> {
  const [cityRows, categoryRows] = await Promise.all([
    db.select({ id: cities.id, names: cities.names, region: cities.region, shops: shopsDeliveringTo }).from(cities).where(eq(cities.active, true)).orderBy(asc(cities.sortOrder)),
    db
      .select({ id: categories.id, parentId: categories.parentId, names: categories.names, icon: categories.icon, skincare: categories.skincare })
      .from(categories)
      .where(and(eq(categories.active, true)))
      .orderBy(asc(categories.sortOrder)),
  ]);
  return { cities: cityRows, categories: categoryRows };
}
