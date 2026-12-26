import { useTranslation } from "react-i18next";

import { type ExploreFilters, type ExploreState, nameFor, type SearchSort } from "@/lib/marketplace/explore";
import { useMarketCity } from "@/lib/marketplace/city";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { formatMad, isMarketLocale, type MarketLocale, pickLocalized } from "@/shared/marketplace";

/** One chosen filter, as Explore's chip row shows it: its label, and how to take it off. */
export type ActiveFilter = { key: string; label: string; remove: () => void };

/**
 * Words for Explore's filters, shared by the screen's chips and the filters sheet: category names
 * from the marketplace's list, concerns from the skin concern words, brands and shops by the names
 * results brought, prices in the Moroccan format.
 */
export function useExploreLabels() {
  const { t, i18n } = useTranslation();
  const meta = useMarketplaceMeta();
  const city = useMarketCity();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";

  const category = (id: string) => {
    const entry = meta.status === "ready" ? meta.meta.categories.find((item) => item.id === id) : undefined;
    return entry ? pickLocalized(entry.names, locale) : id;
  };
  const concern = (id: string) => (i18n.exists(`skinConcerns.${id}`) ? t(`skinConcerns.${id}` as "skinConcerns.acne") : id.replace(/_/g, " "));
  // Price ceilings are round dirhams: "Under 100 MAD" reads cleaner than "Under 100,00 MAD".
  const under = (centimes: number) => t("market.explore.under", { price: formatMad(centimes, locale).replace(",00", "") });
  const round = (centimes: number) => formatMad(centimes, locale).replace(",00", "");
  /** A price range in words: "Under 200 MAD", "From 100 MAD", "100 – 200 MAD". */
  const priceRange = (min: number | null, max: number | null) =>
    min !== null && max !== null
      ? t("market.explore.priceBetween", { min: round(min).replace(/\s*(MAD|درهم)$/u, ""), max: round(max) })
      : max !== null
        ? under(max)
        : min !== null
          ? t("market.explore.from", { price: round(min) })
          : t("market.explore.anyPrice");
  const sort = (value: SearchSort) => t(`market.explore.sort.${value}`);
  const cityNames = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const cityName = cityNames ? pickLocalized(cityNames, locale) : "";

  /** Where a product goes, by city ids: "Delivers to Tangier +2". */
  const deliversTo = (ids: string[]) => {
    const names = ids.flatMap((id) => (meta.status === "ready" ? (meta.meta.cities.find((entry) => entry.id === id)?.names ?? []) : []));
    const cities = names[0] ? pickLocalized(names[0], locale) : "";
    return ids.length > 1 ? t("market.explore.deliversToMore", { cities, count: ids.length - 1 }) : t("market.explore.deliversToCities", { cities });
  };

  return {
    locale,
    deliversTo,
    category,
    concern,
    under,
    priceRange,
    round,
    deals: t("market.explore.deals"),
    canSimulate: t("market.explore.canSimulate"),
    formatPrice: (centimes: number) => formatMad(centimes, locale),
    sort, brand: nameFor, shop: nameFor, cityName, allCities: t("market.explore.allCities") };
}

/** Every filter set on Explore, in the order the sheet lists them, each with its own way off. */
export function activeFilters(
  explore: ExploreState,
  labels: ReturnType<typeof useExploreLabels>,
  actions: {
    setFilters: (patch: Partial<ExploreFilters>) => void;
    toggleFilter: (key: "brands" | "shops" | "concerns" | "ingredients", value: string) => void;
    setSort: (sort: SearchSort) => void;
    setAllCities: (on: boolean) => void;
  },
): ActiveFilter[] {
  const { filters } = explore;
  const list: ActiveFilter[] = [];
  if (explore.sort !== "relevance") list.push({ key: "sort", label: labels.sort(explore.sort), remove: () => actions.setSort("relevance") });
  if (explore.allCities) list.push({ key: "cities", label: labels.allCities, remove: () => actions.setAllCities(false) });
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    list.push({ key: "price", label: labels.priceRange(filters.minPrice, filters.maxPrice), remove: () => actions.setFilters({ minPrice: null, maxPrice: null }) });
  }
  if (filters.deals) list.push({ key: "deals", label: labels.deals, remove: () => actions.setFilters({ deals: false }) });
  if (filters.simulatable) list.push({ key: "sim", label: labels.canSimulate, remove: () => actions.setFilters({ simulatable: false }) });
  if (filters.category) list.push({ key: "category", label: labels.category(filters.category), remove: () => actions.setFilters({ category: null }) });
  for (const slug of filters.brands) list.push({ key: `brand:${slug}`, label: labels.brand(slug), remove: () => actions.toggleFilter("brands", slug) });
  for (const slug of filters.shops) list.push({ key: `shop:${slug}`, label: labels.shop(slug), remove: () => actions.toggleFilter("shops", slug) });
  for (const id of filters.concerns) list.push({ key: `concern:${id}`, label: labels.concern(id), remove: () => actions.toggleFilter("concerns", id) });
  for (const name of filters.ingredients) list.push({ key: `ingredient:${name}`, label: name, remove: () => actions.toggleFilter("ingredients", name) });
  return list;
}
