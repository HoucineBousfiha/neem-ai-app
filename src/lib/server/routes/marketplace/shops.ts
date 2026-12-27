import { publicBriefly } from "@/lib/server/http";
import { areaParam, parseShopList, shopList, type ShopList } from "@/lib/server/marketplace/catalog";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceShopsResponse = ShopList;

/**
 * Explore's Shops (PLAN.md 7.16): the shops delivering to `?city=` (every city when absent), selling
 * in `category`, only those with deals (`deal=1`) or verified (`verified=1`). Public.
 */
export async function GET(request: Request) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const body: MarketplaceShopsResponse = await shopList(parseShopList(new URL(request.url).searchParams, areaParam(request)));
    return Response.json(body, { headers: publicBriefly });
  });
}
