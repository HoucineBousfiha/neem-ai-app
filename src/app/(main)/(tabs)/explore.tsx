import { type Href, router, useLocalSearchParams, useScrollToTop } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, useAnimatedScrollHandler } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { activeFilters, useExploreLabels } from "@/components/market/explore-labels";
import { CLEAR_FILTERS_SPACE, ClearFiltersButton } from "@/components/market/clear-filters-button";
import { FilterChip } from "@/components/market/filter-chip";
import { locationMessage } from "@/components/market/location-message";
import { ProductGrid, ProductGridSkeleton } from "@/components/market/product-card";
import { ShopList } from "@/components/market/shop-list";
import { SearchField } from "@/components/market/search-field";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TextTabs } from "@/components/text-tabs";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { TabScrollMarker } from "@/components/tabs/tab-scroll-marker";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { marketArea, setMarketArea, setMarketCity, useShownCities } from "@/lib/marketplace/city";
import { openCities, useCityNames } from "@/lib/marketplace/city-names";
import {
  applyExploreLink,
  clearExplore,
  clearFilters,
  clearShopFilters,
  filterCount,
  searchExactWords,
  setFilters,
  setShow,
  setSort,
  setVerifiedShops,
  toggleFilter,
  type SearchSort,
  type Understood,
  useExplore,
  useSearchResults,
  useShopResults,
} from "@/lib/marketplace/explore";
import { type Located, locateCity } from "@/lib/marketplace/locate";
import { useMyProducts } from "@/lib/marketplace/my-products";
import { type MarketCategory, useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { pickLocalized, unfoundListing } from "@/shared/marketplace";
import { everyCity } from "@/shared/marketplace/area";
import { useThemeColors } from "@/theme/colors";
import { useTabEntrance } from "@/theme/motion";

/** The categories' rail, and the products' side padding beside it. */
const RAIL = 88;
const GUTTER = 10;
/** "Under 200 MAD", the quick price chip (centimes). */
const QUICK_CEILING = 20_000;
const SORTS: SearchSort[] = ["relevance", "nearby", "price_asc", "price_desc", "newest"];

/**
 * Categories (PLAN.md 7.2): the products of the cities the buyer chose (PLAN.md 7.17), open to guests.
 * - The search and the quick filters stay at the top.
 * - The categories stand in a rail at the start; tapping one changes the products beside it in
 *   place, so a buyer moves between categories without ever going back.
 * - Searching gives the products the whole width. Suggestions come while typing; a sentence that is
 *   sent ("serum for dark spots under 200") is read by Neem into filters, shown with a way back, and
 *   the microphone searches by voice in English, French or Arabic.
 * - Products or Shops (PLAN.md 7.16): the same page lists the shops, those selling in the category
 *   the rail is on. Home's "Shops you can trust" opens it there.
 * - "Near you" finds the buyer's city (approximate location, asked once) and puts the shops that
 *   deliver there fastest first.
 * - Words, filters and sort are kept while the buyer opens products.
 */
export default function Explore() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { width } = useWindowDimensions();
  const city = useShownCities();
  const places = useCityNames();
  const explore = useExplore();
  const labels = useExploreLabels();
  const meta = useMarketplaceMeta();
  const refreshMeta = useRefreshMarketplaceMeta();
  const words = explore.text.trim();
  // Words search every category: the rail steps aside for the results.
  const browsing = words === "";
  const inShops = browsing && explore.show === "shops";
  const { state, stale, refresh } = useSearchResults(explore, city, !inShops);
  const shops = useShopResults(explore, city, inShops);
  const entrance = useTabEntrance();
  const { pull, refreshing, refreshControl } = useNeemRefresh(() => Promise.all([inShops ? shops.refresh() : refresh(), refreshMeta()]));

  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const onScroll = useAnimatedScrollHandler((event) => {
    pull.set(Math.max(0, -event.contentOffset.y));
  });

  // "Near you": the buyer's city from an approximate location, then the shops nearest to it first.
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<Located | null>(null);
  const cities = meta.status === "ready" ? meta.meta.cities : [];
  const toggleNearby = async () => {
    if (explore.sort === "nearby") {
      setSort("relevance");
      setLocated(null);
      return;
    }
    setLocating(true);
    const result = await locateCity(cities);
    setLocating(false);
    setLocated(result);
    if (result.status === "found") {
      setMarketCity(result.cityId);
      setSort("nearby");
    }
  };

  // The sort menu, open under its chip over the products.
  const [sorting, setSorting] = useState(false);
  useEffect(() => {
    if (!sorting) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSorting(false);
      return true;
    });
    return () => sub.remove();
  }, [sorting]);
  const pickSort = (sort: SearchSort) => {
    setSorting(false);
    if (sort === explore.sort) return;
    // "Near you" needs the buyer's city first, like its chip.
    if (sort === "nearby") void toggleNearby();
    else {
      setLocated(null);
      setSort(sort);
    }
  };

  // A link with a search (`?q=`, `category`, `brand`, `concern`, `sort`), or to the shops (`show=shops`), starts it once it arrives.
  const link = useLocalSearchParams<{ q?: string; category?: string; brand?: string; concern?: string; sort?: string; show?: string }>();
  const linkKey = [link.q, link.category, link.brand, link.concern, link.sort, link.show].join("|");
  useEffect(() => {
    if (linkKey === "|||||") return;
    applyExploreLink({ q: link.q, category: link.category, brand: link.brand, concern: link.concern, sort: link.sort, show: link.show });
    // Only when the link itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  // Another category or search starts at its first product.
  const { category } = explore.filters;
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [category, explore.submitted, inShops]);

  const categories = meta.status === "ready" ? meta.meta.categories.filter((entry) => !entry.parentId) : [];
  const pane = width - (browsing ? RAIL : 0) - GUTTER * 2;
  const results = state.status === "ready" ? state.data : null;
  const understood = results?.understood && explore.submitted && !explore.exact ? results.understood : null;

  // While browsing, the rail shows the category; the quick chips stand for their own filters; the
  // rest of what is on shows as removable chips.
  const quickPrice = explore.filters.maxPrice === QUICK_CEILING && explore.filters.minPrice === null;
  const chips = activeFilters(explore, labels, { setFilters, toggleFilter, setSort }).filter(
    (chip) =>
      !(
        chip.key === "deals" ||
        chip.key === "sim" ||
        chip.key === "sort" ||
        (chip.key === "price" && quickPrice) ||
        (chip.key === "category" && browsing)
      ),
  );
  // The sort has its own chip, and while browsing the rail shows the category.
  const filtersOn = filterCount(explore) - (browsing && category ? 1 : 0) - (explore.sort !== "relevance" ? 1 : 0);
  const clearAll = () => {
    if (filtersOn > 0) {
      // The words searched stay, and so does the rail's category: it is where the buyer is.
      clearFilters();
      if (browsing) setFilters({ category });
    } else clearExplore();
    setLocated(null);
  };

  const shopFiltersOn = (explore.filters.deals ? 1 : 0) + (explore.verifiedShops ? 1 : 0);
  const clearOn = inShops ? shopFiltersOn > 0 : filtersOn > 0;
  const title = browsing ? (category ? labels.category(category) : t(inShops ? "market.shops.all" : "market.explore.allProducts")) : null;
  const total = inShops ? (shops.state.status === "ready" ? shops.state.data.total : 0) : (results?.total ?? 0);
  const totalLabel = inShops
    ? t(total === 1 ? "market.shops.countOne" : "market.shops.countMany", { count: total })
    : t(total === 1 ? "market.explore.resultsOne" : "market.explore.resultsMany", { count: total });

  // Which cities the products come from, always in sight: a tap changes them.
  const citiesChip = (
    <FilterChip
      label={places.label}
      icon={{ ios: "mappin.and.ellipse", android: "location_on" }}
      active={false}
      onPress={() => {
        setSorting(false);
        openCities();
      }}
    />
  );
  const showEveryCity = places.everywhere ? undefined : () => setMarketArea(everyCity(marketArea()));

  return (
    <View className="flex-1 bg-canvas" style={{ paddingTop: insets.top }}>
      <View className="px-3 pb-2 pt-0.5">
        <SearchField words={words} />
      </View>

      <Animated.View style={[{ flex: 1 }, entrance]}>
        {browsing && (
          <TextTabs
            tabs={[
              { value: "products", label: t("market.shops.products") },
              { value: "shops", label: t("market.shops.shops") },
            ]}
            value={explore.show}
            onChange={(show) => {
              setSorting(false);
              setShow(show);
            }}
          />
        )}
        {/* Filters, the quick ones, then what else is on: each chip takes its filter off. */}
        <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          <ScrollView key={inShops ? "shops" : "products"} horizontal showsHorizontalScrollIndicator={false} contentContainerClassName={`gap-2 px-3 pb-2.5 ${browsing ? "pt-2.5" : ""}`} keyboardShouldPersistTaps="handled">
            {inShops ? (
              <>
                {citiesChip}
                <FilterChip label={t("market.shops.verified")} active={explore.verifiedShops} onPress={() => setVerifiedShops(!explore.verifiedShops)} />
                <FilterChip label={labels.deals} flame active={explore.filters.deals} onPress={() => setFilters({ deals: !explore.filters.deals })} />
              </>
            ) : (
              <>
                <FilterChip
                  label={filtersOn > 0 ? `${t("market.explore.filters")} · ${filtersOn}` : t("market.explore.filters")}
                  icon={{ ios: "slider.horizontal.3", android: "tune" }}
                  active={false}
                  onPress={() => {
                    setSorting(false);
                    router.push("/explore-filters" as Href);
                  }}
                />
                <FilterChip label={labels.sort(explore.sort)} active={false} expanded={sorting} onPress={() => setSorting((open) => !open)} />
                {citiesChip}
                {chips.map((chip) => (
                  <FilterChip key={chip.key} label={chip.label} active={false} removable onPress={chip.remove} />
                ))}
                <FilterChip label={labels.deals} flame active={explore.filters.deals} onPress={() => setFilters({ deals: !explore.filters.deals })} />
                <FilterChip
                  label={locating ? t("market.explore.locating") : t("market.explore.nearYou")}
                  active={explore.sort === "nearby"}
                  onPress={() => void toggleNearby()}
                />
                <FilterChip label={labels.canSimulate} active={explore.filters.simulatable} onPress={() => setFilters({ simulatable: !explore.filters.simulatable })} />
                <FilterChip
                  label={labels.under(QUICK_CEILING)}
                  active={quickPrice}
                  onPress={() => setFilters(quickPrice ? { minPrice: null, maxPrice: null } : { minPrice: null, maxPrice: QUICK_CEILING })}
                />
              </>
            )}
          </ScrollView>
        </View>

        <View className="flex-1 flex-row">
          {browsing && <CategoryRail categories={categories} loading={meta.status === "loading"} selected={category} bottom={tabBarSpace} />}

          <View className="flex-1">
            <TabScrollMarker>
              <Animated.ScrollView
                ref={scrollRef}
                className="flex-1"
                onScroll={onScroll}
                scrollEventThrottle={16}
                refreshControl={refreshControl}
                contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: tabBarSpace + 24 + (clearOn ? CLEAR_FILTERS_SPACE : 0) }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
              >
                <PullIndicator pull={pull} refreshing={refreshing} center={8} />

                {located && located.status !== "found" && (
                  <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} className="mb-3">
                    <LocationNotice located={located} onDismiss={() => setLocated(null)} />
                  </Animated.View>
                )}
                {understood && (
                  <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} className="mb-3">
                    <UnderstoodCard understood={understood} />
                  </Animated.View>
                )}

                {!browsing && <OwnProductNotice words={words} />}

                <View className="mb-2.5 min-h-[24px] flex-row items-baseline justify-between gap-2">
                  {title && (
                    <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[17px] text-heading">
                      {title}
                    </Text>
                  )}
                  {total > 0 && (
                    <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                      {totalLabel}
                    </Text>
                  )}
                </View>

                {inShops ? (
                  <ShopList
                    results={shops}
                    width={pane}
                    narrowed={shopFiltersOn > 0}
                    onAllCities={showEveryCity}
                  />
                ) : state.status === "loading" ? (
                  <ProductGridSkeleton width={pane} count={6} />
                ) : state.status === "error" ? (
                  <ErrorState body={t("market.explore.loadFailed")} onRetry={state.retry} />
                ) : results && results.cards.length === 0 && results.elsewhere.length > 0 ? null : results && results.cards.length === 0 ? (
                  <View className="items-center px-2 py-12">
                    <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[17px] leading-[23px] text-heading">
                      {browsing && filtersOn === 0 ? t("market.explore.emptyCategory") : t("market.explore.noResultsTitle")}
                    </Text>
                    <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
                      {browsing && filtersOn === 0
                        ? places.everywhere
                          ? t("market.explore.emptyAll")
                          : t("market.explore.emptyCategoryBody", { city: places.shownPlace })
                        : t("market.explore.noResultsBody")}
                    </Text>
                    {filtersOn === 0 && browsing && showEveryCity && (
                      <View className="mt-4">
                        <PrimaryButton compact label={t("market.city.showAll")} onPress={showEveryCity} />
                      </View>
                    )}
                    {filtersOn === 0 && !browsing && (
                      <View className="mt-4">
                        <PrimaryButton compact label={t("market.explore.clearAll")} onPress={clearAll} />
                      </View>
                    )}
                  </View>
                ) : results ? (
                  // While a new answer comes, the last one stays, dimmed, so the grid doesn't flash.
                  <View style={{ opacity: stale ? 0.5 : 1 }}>
                    <ProductGrid products={results.cards} width={pane} />
                  </View>
                ) : null}
                {!inShops && results && results.elsewhere.length > 0 && (
                  <View className={results.cards.length > 0 ? "mt-8" : ""} style={{ opacity: stale ? 0.5 : 1 }}>
                    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] leading-[23px] text-heading">
                      {t("market.explore.elsewhereTitle", { city: places.shownPlace })}
                    </Text>
                    <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                      {t("market.explore.elsewhereBody")}
                    </Text>
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={showEveryCity} className="mb-3 mt-1.5 self-start active:opacity-60">
                      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
                        {t("market.city.showAll")}
                      </Text>
                    </Pressable>
                    <ProductGrid products={results.elsewhere} width={pane} />
                  </View>
                )}
              </Animated.ScrollView>
            </TabScrollMarker>
            <ClearFiltersButton visible={clearOn} bottom={tabBarSpace + 12} onPress={inShops ? clearShopFilters : clearAll} />
          </View>
          {sorting && <SortMenu value={explore.sort} label={labels.sort} onPick={pickSort} onClose={() => setSorting(false)} />}
        </View>
      </Animated.View>
    </View>
  );
}

/** The seller searches for their own product, and buyers can't find it yet: why, and where to look. */
function OwnProductNotice({ words }: { words: string }) {
  const { t } = useTranslation();
  const { products } = useMyProducts();
  const own = products.status === "ready" ? unfoundListing(products.listings, words) : null;
  if (!own || own.state === "live") return null;
  return (
    <GlassSurface radius={16} elevated={false} className="mb-3 px-4 py-3">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] leading-[20px] text-heading">
        {t("market.explore.own.title", { name: own.name })}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground">
        {t(`market.explore.own.${own.state}`)}
      </Text>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push("/my-shop/products" as Href)} className="mt-2 self-start active:opacity-60">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
          {t("market.explore.own.open")}
        </Text>
      </Pressable>
    </GlassSurface>
  );
}

/** Every category down the start side, the chosen one opening onto its products. */
function CategoryRail({ categories, loading, selected, bottom }: { categories: MarketCategory[]; loading: boolean; selected: string | null; bottom: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const labels = useExploreLabels();
  const scroll = useRef<ScrollView>(null);
  // Opened on a category from Home, the rail shows it.
  const index = selected ? categories.findIndex((category) => category.id === selected) + 1 : 0;
  useEffect(() => {
    scroll.current?.scrollTo({ y: Math.max(0, index * RAIL_ITEM - RAIL_ITEM * 2.5), animated: true });
  }, [index]);
  const item = (id: string | null, label: string, icon: string | null) => {
    const on = id === selected;
    return (
      <Pressable
        key={id ?? "all"}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        onPress={() => {
          if (on) return;
          selectionHaptic();
          setFilters({ category: id });
        }}
        className="items-center justify-center px-1 active:opacity-60"
        style={{ height: RAIL_ITEM, backgroundColor: on ? colors.canvas : "transparent" }}
      >
        <SymbolView name={id ? categoryIcon(icon) : { ios: "square.grid.2x2", android: "grid_view" }} size={23} tintColor={on ? colors.mark : colors.foregroundMuted} />
        <Text numberOfLines={2} maxFontSizeMultiplier={1.1} className={`mt-1 text-center text-[11.5px] leading-[14px] ${on ? "font-sans-semibold text-heading" : "font-sans-medium text-foreground-muted"}`}>
          {label}
        </Text>
        {on && <View className="absolute bottom-3 start-0 top-3 w-[3px] rounded-full" style={{ backgroundColor: colors.brand }} />}
      </Pressable>
    );
  };
  return (
    <ScrollView ref={scroll} accessibilityRole="tablist" className="bg-surface-muted" style={{ width: RAIL, flexGrow: 0 }} contentContainerStyle={{ paddingBottom: bottom + 16 }} showsVerticalScrollIndicator={false}>
      {item(null, t("market.explore.allCategories"), null)}
      {loading ? (
        <SkeletonGroup label={t("market.explore.loading")} className="items-center">
          {Array.from({ length: 7 }, (_, i) => (
            <View key={i} className="items-center justify-center gap-2" style={{ height: RAIL_ITEM }}>
              <Skeleton width={26} height={26} radius={13} />
              <Skeleton width={50} height={10} />
            </View>
          ))}
        </SkeletonGroup>
      ) : (
        categories.map((category) => item(category.id, pickLocalized(category.names, labels.locale), category.icon))
      )}
    </ScrollView>
  );
}
const RAIL_ITEM = 74;

/** Why "Near you" couldn't find the city, with the way forward (Settings, or choosing the city). */
function LocationNotice({ located, onDismiss }: { located: Located; onDismiss: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={16} elevated={false} className="px-4 py-3">
      <View className="flex-row gap-2.5">
        <SymbolView name={{ ios: "location.slash", android: "location_off" }} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
        <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
          {locationMessage(t, located)}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t("market.explore.dismiss")} hitSlop={10} onPress={onDismiss} className="active:opacity-60">
          <SymbolView name={{ ios: "xmark", android: "close" }} size={11} weight="bold" tintColor={colors.foregroundSubtle} />
        </Pressable>
      </View>
      <View className="mt-2.5 flex-row gap-4 ps-[26px]">
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            onDismiss();
            openCities();
          }}
          className="active:opacity-60"
        >
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
            {t("market.explore.chooseCity")}
          </Text>
        </Pressable>
        {located.status === "denied" && located.settings && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void Linking.openSettings()} className="active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
              {t("market.explore.openSettings")}
            </Text>
          </Pressable>
        )}
      </View>
    </GlassSurface>
  );
}

/**
 * What Neem read in a sentence search, as chips, with the way back to matching the exact words (the
 * reading is a guess; the buyer stays in charge).
 */
function UnderstoodCard({ understood }: { understood: Understood }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const labels = useExploreLabels();
  const parts = [
    understood.category ? labels.category(understood.category) : null,
    understood.brand?.name ?? null,
    ...understood.concerns.map(labels.concern),
    ...understood.ingredients,
    understood.maxPrice !== null ? labels.under(understood.maxPrice) : null,
    understood.minPrice !== null ? t("market.explore.from", { price: labels.formatPrice(understood.minPrice) }) : null,
    understood.keywords ? `“${understood.keywords}”` : null,
  ].filter((part): part is string => Boolean(part));

  return (
    <GlassSurface radius={16} className="px-4 py-3.5">
      <View className="flex-row items-center gap-2">
        <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={15} weight="semibold" tintColor={colors.mark} />
        <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-semibold text-[14px] text-heading">
          {t("market.explore.understood")}
        </Text>
      </View>
      <View className="mt-2.5 flex-row flex-wrap gap-1.5">
        {parts.map((part) => (
          <View key={part} className={`h-7 justify-center rounded-full px-3 ${GLASS_LITE}`}>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans-medium text-[13px] text-heading">
              {part}
            </Text>
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={searchExactWords} className="mt-3 self-start active:opacity-60">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
          {t("market.explore.exactWords")}
        </Text>
      </Pressable>
    </GlassSurface>
  );
}

/** The sort choices, dropped under the chips over the dimmed products: one tap picks and closes. */
function SortMenu({ value, label, onPick, onClose }: { value: SearchSort; label: (sort: SearchSort) => string; onPick: (sort: SearchSort) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} className="absolute inset-0">
      <Pressable accessibilityRole="button" accessibilityLabel={t("market.explore.cancelSearch")} onPress={onClose} className="absolute inset-0 bg-black/40" />
      <View accessibilityRole="radiogroup" className="rounded-b-[16px] bg-canvas px-4 pb-1.5">
        {SORTS.map((sort, i) => {
          const active = sort === value;
          return (
            <Pressable key={sort} accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={() => onPick(sort)} className="active:opacity-60">
              {i > 0 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.cardEdge }} />}
              <View className="h-[48px] flex-row items-center justify-between gap-3">
                <Text maxFontSizeMultiplier={1.2} className={`text-left text-[16px] text-heading ${active ? "font-sans-semibold" : "font-sans"}`}>
                  {label(sort)}
                </Text>
                {active && <SymbolView name={{ ios: "checkmark", android: "check" }} size={16} weight="semibold" tintColor={colors.mark} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}
