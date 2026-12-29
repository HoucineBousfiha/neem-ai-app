import { shopDetail, type ShopDetail } from "@/lib/server/marketplace/catalog";
import { error } from "@/lib/server/http";
import { keptPage } from "@/lib/server/kept-pages";

export type MarketplaceShopResponse = ShopDetail;

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A shop's page: its profile, contacts, delivery zones and what it sells. Public. */
export async function GET(request: Request, params: Record<string, string>) {
  const slug = params.slug ?? "";
  if (!SLUG.test(slug)) return error("not_found", 404);
  return keptPage(request, { key: `shop:${slug}`, read: (): Promise<MarketplaceShopResponse | null> => shopDetail(slug) });
}
