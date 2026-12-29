import { noStore } from "@/lib/server/http";
import { keptPage } from "@/lib/server/kept-pages";
import { areaParam } from "@/lib/server/marketplace/catalog";
import { parseSearch, searchCatalog, type SearchResult } from "@/lib/server/marketplace/search";

export type MarketplaceSearchResponse = SearchResult;

/**
 * Explore's search (PLAN.md 7.2): the products matching `q` and the filters, buyable in `?city=`
 * (every city when absent), with the choices each filter offers. Public, like every catalog read.
 */
export function GET(request: Request) {
  const input = parseSearch(new URL(request.url), areaParam(request));
  return keptPage(request, { key: `search:${JSON.stringify(input)}`, read: (): Promise<MarketplaceSearchResponse> => searchCatalog(request, input), headers: noStore });
}
