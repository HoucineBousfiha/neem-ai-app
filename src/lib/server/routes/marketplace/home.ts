import { cityParam, homeSections, type HomeSections } from "@/lib/server/marketplace/catalog";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceHomeResponse = HomeSections;

/**
 * Home's marketplace sections (PLAN.md 7.2), for the buyer's city (`?city=casablanca`). Public
 * (guests browse too) and briefly cached.
 */
export async function GET(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const body: MarketplaceHomeResponse = await homeSections(cityParam(request));
    return Response.json(body, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  });
}
