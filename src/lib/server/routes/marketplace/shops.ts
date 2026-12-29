import { keptPage } from "@/lib/server/kept-pages";
import { areaParam, parseShopList, shopList, type ShopList } from "@/lib/server/marketplace/catalog";

export type MarketplaceShopsResponse = ShopList;

/**
 * Explore's Shops (PLAN.md 7.16): the shops delivering to `?city=` (every city when absent), selling
 * in `category`, only those with deals (`deal=1`) or verified (`verified=1`). Public.
 */
export function GET(request: Request) {
  const filters = parseShopList(new URL(request.url).searchParams, areaParam(request));
  return keptPage(request, { key: `shops:${JSON.stringify(filters)}`, read: (): Promise<MarketplaceShopsResponse> => shopList(filters) });
}
