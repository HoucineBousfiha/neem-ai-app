import { noStore } from "@/lib/server/http";
import { cityParam } from "@/lib/server/marketplace/catalog";
import { type SearchSuggestions, suggestSearch } from "@/lib/server/marketplace/search";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceSuggestResponse = SearchSuggestions;

/**
 * Explore's suggestions as the buyer types (`?q=`, `?city=`): matching products and brands; with
 * nothing typed, trending searches and the biggest brands. Public, like every catalog read.
 */
export async function GET(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 120);
    const body: MarketplaceSuggestResponse = await suggestSearch(q, cityParam(request));
    return Response.json(body, { headers: noStore });
  });
}
