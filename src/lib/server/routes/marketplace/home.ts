import { sql } from "drizzle-orm";

import { brandSummaries, type BrandSummary, cityParam, type ListingCard, listingCards, shopSummaries, type ShopSummary } from "@/lib/server/marketplace/catalog";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceHomeResponse = {
  popular: ListingCard[];
  deals: ListingCard[];
  newest: ListingCard[];
  shops: ShopSummary[];
  brands: BrandSummary[];
};

/**
 * Home's marketplace sections (PLAN.md 7.2), for the buyer's city (`?city=casablanca`): popular
 * products (sold by the most shops until orders can rank them), deals, new arrivals, shops and
 * brands. Public (guests browse too) and briefly cached.
 */
export async function GET(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const cityId = cityParam(request);
    const [popular, deals, newest, shops, brands] = await Promise.all([
      listingCards({ cityId, order: sql`counts.shop_count desc, p.created_at desc`, limit: 10 }),
      listingCards({
        cityId,
        where: sql`best.compare_at_price > best.price`,
        order: sql`(best.compare_at_price - best.price)::float / best.compare_at_price desc`,
        limit: 10,
      }),
      listingCards({ cityId, order: sql`p.created_at desc`, limit: 8 }),
      shopSummaries(cityId, 8),
      brandSummaries(12),
    ]);
    const body: MarketplaceHomeResponse = { popular, deals, newest, shops, brands };
    return Response.json(body, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  });
}
