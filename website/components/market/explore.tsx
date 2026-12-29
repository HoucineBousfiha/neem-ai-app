import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { listCategories, readSearch, readShops, showsOldCopy } from "@/lib/data/marketplace";
import type { Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { listKeys, shopKeys } from "@/lib/market/list-keys";
import { currentArea } from "@/lib/market/city";
import { FEW } from "@/lib/market/filters";
import { marketStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";

import { ExploreView } from "./explore-view";
import { LivePage } from "./live";
import { PAGE } from "./parts";
import { ShopsView } from "./shops-view";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function queryOf(searchParams: SearchParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) for (const entry of [value].flat()) if (entry !== undefined) params.append(key, entry);
  return params;
}

/** The shops, not the products (PLAN.md 7.16). Words always look for products. */
const showsShops = (params: URLSearchParams) => params.get("show") === "shops" && !params.get("q")?.trim();

/** A category's page is worth finding on its own; searches and filters point back to it, unlisted. */
export async function exploreMetadata(locale: Locale, searchParams: SearchParams): Promise<Metadata> {
  const [params, strings, categories] = await Promise.all([queryOf(searchParams), marketStrings(locale), listCategories(locale)]);
  const { web, t } = translators(strings);
  if (showsShops(params)) {
    const narrowed = [...params.keys()].some((key) => key !== "show");
    return pageMetadata(locale, "/explore?show=shops", { title: web("shopsTitle"), description: web("shopsDescription"), ...(narrowed && { robots: { index: false, follow: true } }) });
  }
  const category = categories.find((entry) => entry.id === params.get("category"));
  const narrowed = [...params.keys()].some((key) => key !== "category");
  const q = params.get("q")?.trim();
  const page = category
    ? { path: `/explore?category=${category.id}`, title: category.name, description: web("categoryDescription", { category: category.name }) }
    : { path: "/explore", title: q ? t("explore.searchFor", { query: q }) : web("exploreTitle"), description: web("exploreDescription") };
  return pageMetadata(locale, page.path, { title: page.title, description: page.description, ...(narrowed && { robots: { index: false, follow: true } }) });
}

export async function ExplorePage({ locale, searchParams }: { locale: Locale; searchParams: SearchParams }) {
  const [params, area] = await Promise.all([queryOf(searchParams), currentArea()]);
  if (showsShops(params)) {
    const [list, categories] = await Promise.all([readShops(params.toString(), area), listCategories(locale)]);
    const wanted = params.get("category");
    if (wanted && !categories.some((entry) => entry.id === wanted)) notFound();
    return (
      <div className={PAGE}>
        <LivePage keys={shopKeys(list.shops)} old={showsOldCopy()} />
        <ShopsView query={params.toString()} list={list} />
      </div>
    );
  }
  const [result, categories] = await Promise.all([readSearch(params.toString(), area), listCategories(locale)]);
  const wanted = params.get("category");
  if (wanted && !categories.some((entry) => entry.id === wanted)) notFound();
  // A short list is followed by other products for the same cities, so the visit goes on.
  const others = result.total <= FEW ? (await readSearch("ai=0", area)).cards : [];
  const had = new Set([...result.cards, ...result.elsewhere].map((card) => card.slug));
  return (
    <div className={PAGE}>
      <LivePage keys={listKeys([...result.cards, ...result.elsewhere])} old={showsOldCopy()} />
      <ExploreView query={params.toString()} result={result} others={others.filter((card) => !had.has(card.slug)).slice(0, 12)} />
    </div>
  );
}
