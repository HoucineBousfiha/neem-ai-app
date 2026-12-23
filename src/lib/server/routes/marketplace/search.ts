import { noStore } from "@/lib/server/http";
import { cityParam } from "@/lib/server/marketplace/catalog";
import { parseSearch, searchCatalog, type SearchResult } from "@/lib/server/marketplace/search";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceSearchResponse = SearchResult;

/**
 * Explore's search (PLAN.md 7.2): the products matching `q` and the filters, buyable in `?city=`
 * (every city when absent), with the choices each filter offers. Public, like every catalog read.
 */
export async function GET(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const body: MarketplaceSearchResponse = await searchCatalog(request, parseSearch(new URL(request.url), cityParam(request)));
    return Response.json(body, { headers: noStore });
  });
}
