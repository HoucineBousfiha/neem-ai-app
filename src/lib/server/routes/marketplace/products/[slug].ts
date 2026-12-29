import { areaParam, productDetail, type ProductDetail } from "@/lib/server/marketplace/catalog";
import { error } from "@/lib/server/http";
import { keptPage } from "@/lib/server/kept-pages";
import { writeArea } from "@/shared/marketplace/area";

export type MarketplaceProductResponse = ProductDetail;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A product page: the product, its variants, every shop's offer (delivery to `?city=`) and related products. */
export async function GET(request: Request, params: Record<string, string>) {
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  const area = areaParam(request);
  return keptPage(request, { key: `product:${slug}:${writeArea(area)}`, read: (): Promise<MarketplaceProductResponse | null> => productDetail(slug, area) });
}
