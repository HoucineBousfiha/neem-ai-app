// Server-only: a scanned product found in the marketplace (PLAN.md 7.6 "Scan → catalog match"), so
// the analysis and the simulation can say "Available from N shops" and lead to its offers.

import { sql } from "drizzle-orm";

import { type ListingCard, listingCards } from "@/lib/server/marketplace/catalog";
import type { Area } from "@/shared/marketplace/area";

/**
 * How close a scan must be to a catalog product to count as the same product. Checked against the
 * catalog: French packaging and extra words (sizes, "for dry skin") still match; another product of
 * the same brand (a cleanser for a cream, an eye cream) doesn't.
 */
const BRAND_MIN = 0.6;
const NAME_MIN = 0.45;
const NAME_SIMILARITY_MIN = 0.3;

/**
 * The published product the scan's brand and name read as, with its best offer and shop count
 * (in the cities shown); null when nothing matches closely or no shop sells it.
 * A scan without a brand matches nothing: a name alone is too easy to mistake.
 */
export async function scanListing(product: { brand: string | null; name: string | null }, area: Area): Promise<ListingCard | null> {
  const brand = product.brand?.trim().slice(0, 80);
  const name = product.name?.trim().slice(0, 160);
  if (!brand || !name) return null;
  const nameScore = sql`greatest(similarity(catalog_search_normalize(p.name), catalog_search_normalize(${name})), word_similarity(catalog_search_normalize(p.name), catalog_search_normalize(${name})))`;
  const [card] = await listingCards({
    area,
    where: sql`similarity(catalog_search_normalize(b.name), catalog_search_normalize(${brand})) >= ${BRAND_MIN}
      and similarity(catalog_search_normalize(p.name), catalog_search_normalize(${name})) >= ${NAME_SIMILARITY_MIN}
      and ${nameScore} >= ${NAME_MIN}`,
    order: sql`${nameScore} desc, best.price asc`,
    limit: 1,
  });
  return card ?? null;
}
