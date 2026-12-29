import { keptPage } from "@/lib/server/kept-pages";
import { areaParam, homeSections, type HomeSections } from "@/lib/server/marketplace/catalog";
import { writeArea } from "@/shared/marketplace/area";

export type MarketplaceHomeResponse = HomeSections;

/**
 * Home's marketplace sections (PLAN.md 7.2), for the buyer's city (`?city=casablanca`). Public
 * (guests browse too) and briefly cached.
 */
export function GET(request: Request) {
  const area = areaParam(request);
  return keptPage(request, { key: `home:${writeArea(area)}`, read: (): Promise<MarketplaceHomeResponse> => homeSections(area) });
}
