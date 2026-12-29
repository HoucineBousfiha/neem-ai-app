import { noStore } from "@/lib/server/http";
import { keptPage } from "@/lib/server/kept-pages";
import { areaParam } from "@/lib/server/marketplace/catalog";
import { type SearchSuggestions, suggestSearch } from "@/lib/server/marketplace/search";
import { writeArea } from "@/shared/marketplace/area";

export type MarketplaceSuggestResponse = SearchSuggestions;

/**
 * Explore's suggestions as the buyer types (`?q=`, `?city=`): matching products and brands; with
 * nothing typed, trending searches and the biggest brands. Public, like every catalog read.
 */
export function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 120).trim().toLowerCase();
  const area = areaParam(request);
  return keptPage(request, { key: `suggest:${q}:${writeArea(area)}`, read: (): Promise<MarketplaceSuggestResponse> => suggestSearch(q, area), headers: noStore, freshMs: 60_000 });
}
