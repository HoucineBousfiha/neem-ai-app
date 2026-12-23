import { shopDetail, type ShopDetail } from "@/lib/server/marketplace/catalog";
import { error } from "@/lib/server/http";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceShopResponse = ShopDetail;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A shop's page: its profile, contacts, delivery zones and what it sells. Public. */
export async function GET(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const slug = params.slug ?? "";
    if (!SLUG.test(slug)) return error("not_found", 404);
    const shop = await shopDetail(slug);
    if (!shop) return error("not_found", 404);
    const body: MarketplaceShopResponse = shop;
    return Response.json(body, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  });
}
