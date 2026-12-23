import { cityParam, productDetail, type ProductDetail } from "@/lib/server/marketplace/catalog";
import { error } from "@/lib/server/http";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";

export type MarketplaceProductResponse = ProductDetail;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A product page: the product, its variants, every shop's offer (delivery to `?city=`) and related products. */
export async function GET(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.catalog, async () => {
    const slug = params.slug ?? "";
    if (!SLUG.test(slug)) return error("not_found", 404);
    const product = await productDetail(slug, cityParam(request));
    if (!product) return error("not_found", 404);
    const body: MarketplaceProductResponse = product;
    return Response.json(body, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  });
}
