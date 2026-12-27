import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useExploreLabels } from "@/components/market/explore-labels";
import { FilterChip } from "@/components/market/filter-chip";
import { PriceRangeSlider } from "@/components/market/price-range-slider";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { setMarketArea, useMarketArea, useShownCities } from "@/lib/marketplace/city";
import { openCities, useCityNames } from "@/lib/marketplace/city-names";
import {
  clearFilters,
  filterCount,
  PRICE_CEILINGS,
  type SearchSort,
  setFilters,
  setSort,
  toggleFilter,
  useExplore,
  useSearchResults,
} from "@/lib/marketplace/explore";
import { everyCity, isOneCity, onlyCity } from "@/shared/marketplace/area";
import { useThemeColors } from "@/theme/colors";

const SORTS: SearchSort[] = ["relevance", "nearby", "price_asc", "price_desc", "newest"];

/**
 * Explore's filters, a native sheet from the Filters chip (PLAN.md 7.2): sort, delivery, price, then
 * the categories, brands, shops, concerns and ingredients the current results actually hold, each with
 * its count. Every choice applies at once; the button shows how many products are left and closes.
 * A section with nothing to offer stays hidden, unless something in it is chosen.
 */
export default function ExploreFilters() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(96);
  const city = useShownCities();
  const area = useMarketArea();
  const places = useCityNames();
  const explore = useExplore();
  const labels = useExploreLabels();
  const { state } = useSearchResults(explore, city);
  const facets = state.status === "ready" ? state.data.facets : null;
  const total = state.status === "ready" ? state.data.total : null;
  const { filters } = explore;

  // Only choices that leave something; a chosen value is kept even when it holds none now.
  const withChosen = <T extends { count: number }>(list: T[], chosen: string[], key: (item: T) => string, make: (value: string) => T) => [
    ...chosen.filter((value) => !list.some((item) => key(item) === value)).map(make),
    ...list.filter((item) => item.count > 0 || chosen.includes(key(item))),
  ];
  const categories = withChosen(facets?.categories ?? [], filters.category ? [filters.category] : [], (item) => item.id, (id) => ({ id, count: 0 }));
  const brands = withChosen(facets?.brands ?? [], filters.brands, (item) => item.slug, (slug) => ({ slug, name: labels.brand(slug), count: 0 }));
  const shops = withChosen(facets?.shops ?? [], filters.shops, (item) => item.slug, (slug) => ({ slug, name: labels.shop(slug), count: 0 }));
  const concerns = withChosen(facets?.concerns ?? [], filters.concerns, (item) => item.id, (id) => ({ id, count: 0 }));
  const ingredients = withChosen(facets?.ingredients ?? [], filters.ingredients, (item) => item.name, (name) => ({ name, count: 0 }));

  const show =
    total === null ? t("market.explore.filters") : total === 0 ? t("market.explore.showNone") : t(total === 1 ? "market.explore.showOne" : "market.explore.showMany", { count: total });

  // The scroll view comes first in the sheet (native sheets expand by it), with the title row sticky;
  // the button that shows the results and closes stays pinned over its end (a swipe down closes too).
  // Native form sheets want the scroll view first and at most one more view beside it (not collapsable).
  return (
    <>
      <ScrollView
        className="flex-1 bg-canvas"
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingBottom: footerHeight + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="bg-canvas px-6 pb-3 pt-7">
          <View pointerEvents="none" className="absolute bottom-0 start-0 end-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
          <View className="flex-row items-center justify-between gap-3">
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-semibold text-[22px] leading-[29px] text-heading">
              {t("market.explore.filters")}
            </Text>
            {filterCount(explore) > 0 && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={clearFilters} className="active:opacity-60">
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-mark">
                  {t("market.explore.reset")}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <Section title={t("market.explore.sortTitle")}>
          {SORTS.map((sort) => (
            <FilterChip key={sort} label={labels.sort(sort)} active={explore.sort === sort} onPress={() => setSort(sort)} />
          ))}
        </Section>

        <Section title={t("market.city.title")}>
          {area.city && <FilterChip label={places.delivery} active={isOneCity(area)} onPress={() => setMarketArea(onlyCity(area.city!))} />}
          <FilterChip label={t("market.city.all")} active={places.everywhere} onPress={() => setMarketArea(everyCity(area))} />
          {/* Several: chosen in the cities sheet, which takes this one's place. */}
          <FilterChip
            label={area.shown && !isOneCity(area) ? places.label : t("market.explore.chooseCity")}
            icon={{ ios: "mappin.and.ellipse", android: "location_on" }}
            active={area.shown !== null && !isOneCity(area)}
            onPress={() => {
              router.back();
              openCities();
            }}
          />
        </Section>

        <Section title={t("market.explore.priceTitle")}>
          {facets?.price && facets.price.max > facets.price.min ? (
            // Remounted when the filter changes from elsewhere (a chip, Reset), so the handles follow.
            <View className="w-full">
              <PriceRangeSlider
                key={`${filters.minPrice}:${filters.maxPrice}:${facets.price.min}:${facets.price.max}`}
                bounds={facets.price}
                histogram={facets.histogram}
                value={{ min: filters.minPrice, max: filters.maxPrice }}
                format={labels.priceRange}
                onChange={(range) => setFilters({ minPrice: range.min, maxPrice: range.max })}
              />
            </View>
          ) : (
            PRICE_CEILINGS.map((ceiling) => (
              <FilterChip
                key={ceiling}
                label={labels.under(ceiling)}
                active={filters.maxPrice === ceiling && filters.minPrice === null}
                onPress={() => setFilters({ minPrice: null, maxPrice: filters.maxPrice === ceiling ? null : ceiling })}
              />
            ))
          )}
        </Section>

        <Section title={t("market.explore.showOnlyTitle")}>
          <FilterChip label={labels.deals} flame active={filters.deals} onPress={() => setFilters({ deals: !filters.deals })} />
          <FilterChip
            label={labels.canSimulate}
            icon={{ ios: "sparkles", android: "auto_awesome" }}
            active={filters.simulatable}
            onPress={() => setFilters({ simulatable: !filters.simulatable })}
          />
        </Section>

        {categories.length > 0 && (
          <Section title={t("market.explore.categoryTitle")}>
            {categories.map((item) => (
              <FilterChip
                key={item.id}
                label={labels.category(item.id)}
                count={item.count || undefined}
                active={filters.category === item.id}
                onPress={() => setFilters({ category: filters.category === item.id ? null : item.id })}
              />
            ))}
          </Section>
        )}

        {brands.length > 0 && (
          <Section title={t("market.explore.brandTitle")}>
            {brands.map((item) => (
              <FilterChip key={item.slug} multi label={item.name} count={item.count || undefined} active={filters.brands.includes(item.slug)} onPress={() => toggleFilter("brands", item.slug)} />
            ))}
          </Section>
        )}

        {shops.length > 0 && (
          <Section title={t("market.explore.shopTitle")}>
            {shops.map((item) => (
              <FilterChip key={item.slug} multi label={item.name} count={item.count || undefined} active={filters.shops.includes(item.slug)} onPress={() => toggleFilter("shops", item.slug)} />
            ))}
          </Section>
        )}

        {concerns.length > 0 && (
          <Section title={t("market.explore.concernTitle")}>
            {concerns.map((item) => (
              <FilterChip key={item.id} multi label={labels.concern(item.id)} count={item.count || undefined} active={filters.concerns.includes(item.id)} onPress={() => toggleFilter("concerns", item.id)} />
            ))}
          </Section>
        )}

        {ingredients.length > 0 && (
          <Section title={t("market.explore.ingredientTitle")}>
            {ingredients.map((item) => (
              <FilterChip key={item.name} multi label={item.name} count={item.count || undefined} active={filters.ingredients.includes(item.name)} onPress={() => toggleFilter("ingredients", item.name)} />
            ))}
          </Section>
        )}

      </ScrollView>
      <View
        collapsable={false}
        onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
        className="absolute bottom-0 start-0 end-0 bg-canvas px-6 pt-3"
        style={{ paddingBottom: insets.bottom + 12 }}
      >
        <View pointerEvents="none" className="absolute start-0 end-0 top-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
        <PrimaryButton label={show} onPress={() => router.back()} />
      </View>
    </>
  );
}

// Letter-spacing suits Latin capitals but pulls joined Arabic letters apart.
const SECTION_TRACKING = I18nManager.isRTL ? "" : " tracking-[1px]";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-5 px-6">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className={`text-left font-sans-semibold text-[13px] uppercase text-foreground-muted${SECTION_TRACKING}`}>
        {title}
      </Text>
      <View className="mt-2.5 flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}
