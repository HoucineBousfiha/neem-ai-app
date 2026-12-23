import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { CartButton } from "@/components/market/cart-button";
import { CategoryTile, CategoryTileSkeleton } from "@/components/market/category-tile";
import { activeFilters, useExploreLabels } from "@/components/market/explore-labels";
import { FilterChip } from "@/components/market/filter-chip";
import { ProductCard, ProductCardSkeleton } from "@/components/market/product-card";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { productHref } from "@/lib/marketplace/catalog";
import { useCardCart } from "@/lib/marketplace/cart";
import { useMarketCity } from "@/lib/marketplace/city";
import {
  applyExploreLink,
  clearFilters,
  type ExploreState,
  filterCount,
  searchExactWords,
  setAllCities,
  setFilters,
  setSearchText,
  setSort,
  submitSearch,
  toggleFilter,
  type Understood,
  useExplore,
  useSearchResults,
} from "@/lib/marketplace/explore";
import { useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { useStartSimulation } from "@/lib/start-simulation";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/** TabScreen's side padding, and the gap between cards and tiles. */
const GUTTER = 16;
const GAP = 12;
/** Category tiles across the screen; the half tile at the edge shows the row scrolls. */
const TILES_IN_VIEW = 4.4;
const TILE_GAP = 10;

/**
 * Explore (PLAN.md 7.2): search and filters over every product the buyer's city can receive, open to
 * guests. Words are matched in any of the three languages, with typos forgiven; a sent search written
 * as a sentence ("serum for dark spots under 200") is read by Neem into filters, shown as chips with a
 * way back to the exact words. Idle, it shows the categories and every product. The words, filters
 * and sort are kept while the buyer opens products and comes back.
 */
export default function Explore() {
  const { t } = useTranslation();
  const motion = useMotion();
  const { width } = useWindowDimensions();
  const city = useMarketCity();
  const explore = useExplore();
  const labels = useExploreLabels();
  const meta = useMarketplaceMeta();
  const refreshMeta = useRefreshMarketplaceMeta();
  const { state, stale, refresh } = useSearchResults(explore, city);
  const favourites = useFavorites();
  const toggleFavourite = useToggleFavorite();
  const cardCart = useCardCart();
  const startSimulation = useStartSimulation();

  // A link with a search (`?q=`, `category`, `brand`, `concern`, `sort`) starts it once it arrives.
  const link = useLocalSearchParams<{ q?: string; category?: string; brand?: string; concern?: string; sort?: string }>();
  const linkKey = [link.q, link.category, link.brand, link.concern, link.sort].join("|");
  useEffect(() => {
    if (linkKey === "||||") return;
    applyExploreLink({ q: link.q, category: link.category, brand: link.brand, concern: link.concern, sort: link.sort });
    // Only when the link itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  const cardWidth = Math.floor((width - GUTTER * 2 - GAP) / 2);
  const tileWidth = Math.floor((width - GUTTER - TILE_GAP * Math.floor(TILES_IN_VIEW)) / TILES_IN_VIEW);
  const filtersOn = filterCount(explore);
  const idle = explore.text.trim() === "" && filtersOn === 0;
  const chips = activeFilters(explore, labels, { setFilters, toggleFilter, setSort, setAllCities });
  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];
  const results = state.status === "ready" ? state.data : null;
  const understood = results?.understood && explore.submitted && !explore.exact ? results.understood : null;

  return (
    <TabScreen
      title={t("market.explore.title")}
      subtitle={t("market.explore.subtitle")}
      onRefresh={() => Promise.all([refresh(), refreshMeta()])}
      trailing={<CartButton />}
    >
      <Animated.View entering={motion.rise(80)} className="mt-5">
        <SearchBar explore={explore} />
      </Animated.View>

      {/* Filters, then what is on: each chip takes its filter off. */}
      <Animated.View entering={motion.rise(120)} className="-mx-4 mt-3">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4" keyboardShouldPersistTaps="handled">
          <FilterChip
            label={filtersOn > 0 ? `${t("market.explore.filters")} · ${filtersOn}` : t("market.explore.filters")}
            icon={{ ios: "slider.horizontal.3", android: "tune" }}
            active={filtersOn > 0}
            onPress={() => router.push("/explore-filters" as Href)}
          />
          {chips.map((chip) => (
            <FilterChip key={chip.key} label={chip.label} active={false} removable onPress={chip.remove} />
          ))}
        </ScrollView>
      </Animated.View>

      {understood && (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} className="mt-4">
          <UnderstoodCard understood={understood} />
        </Animated.View>
      )}

      {idle && (
        <Animated.View entering={motion.rise(160)} className="mt-6">
          <SectionTitle>{t("market.explore.categories")}</SectionTitle>
          {meta.status === "error" && (
            <View className="mt-3">
              <ErrorState onRetry={meta.retry} />
            </View>
          )}
          {/* One compact row, as on Home, so the products show from the first screen. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-4 mt-3" contentContainerClassName="px-4" contentContainerStyle={{ gap: TILE_GAP }}>
            {meta.status === "loading" ? (
              <SkeletonGroup label={t("market.explore.loading")} className="flex-row" style={{ gap: TILE_GAP }}>
                {[0, 1, 2, 3, 4].map((index) => (
                  <CategoryTileSkeleton key={index} compact width={tileWidth} />
                ))}
              </SkeletonGroup>
            ) : (
              categories.map((category) => (
                <CategoryTile key={category.id} compact category={category} width={tileWidth} onPress={() => setFilters({ category: category.id })} />
              ))
            )}
          </ScrollView>
        </Animated.View>
      )}

      <View className="mt-6">
        {idle ? (
          <SectionTitle>{t("market.explore.allProducts")}</SectionTitle>
        ) : results && results.total > 0 ? (
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="px-1 text-left font-sans-medium text-[15px] text-foreground-muted">
            {t(results.total === 1 ? "market.explore.resultsOne" : "market.explore.resultsMany", { count: results.total })}
          </Text>
        ) : null}

        {state.status === "loading" ? (
          <SkeletonGroup label={t("market.explore.loading")} className="mt-3 flex-row flex-wrap" style={{ gap: GAP }}>
            {[0, 1, 2, 3].map((index) => (
              <ProductCardSkeleton key={index} width={cardWidth} />
            ))}
          </SkeletonGroup>
        ) : state.status === "error" ? (
          <View className="mt-3">
            <ErrorState body={t("market.explore.loadFailed")} onRetry={state.retry} />
          </View>
        ) : results && results.cards.length === 0 ? (
          <Animated.View entering={FadeIn.duration(220)}>
            <GlassSurface radius={26} className="mt-3 items-center px-6 py-8">
              <NoResultsIcon />
              <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
                {t("market.explore.noResultsTitle")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
                {t("market.explore.noResultsBody")}
              </Text>
              {filtersOn > 0 && (
                <View className="mt-5">
                  <PrimaryButton compact label={t("market.explore.clearFilters")} onPress={clearFilters} />
                </View>
              )}
            </GlassSurface>
          </Animated.View>
        ) : results ? (
          // While a new answer comes, the last one stays, dimmed, so the grid doesn't flash.
          <View className="mt-3 flex-row flex-wrap" style={{ gap: GAP, opacity: stale ? 0.55 : 1 }}>
            {results.cards.map((card) => (
              <Animated.View key={card.offerVariantId} layout={LinearTransition.duration(220)} entering={FadeIn.duration(180)}>
                <ProductCard
                  product={card}
                  width={cardWidth}
                  favourite={favourites.has(card.slug)}
                  added={cardCart.inCart(card.offerVariantId)}
                  onOpen={() => router.push(productHref(card.slug))}
                  onFavourite={() => toggleFavourite(card.slug)}
                  onSimulate={startSimulation}
                  onAdd={() => cardCart.add(card.offerVariantId)}
                />
              </Animated.View>
            ))}
          </View>
        ) : null}
      </View>
    </TabScreen>
  );
}

/**
 * The search field: results follow as the buyer types (once typing pauses); pressing Search sends
 * the words, which lets Neem read a sentence. Home's search opens Explore with the cursor here.
 */
function SearchBar({ explore }: { explore: ExploreState }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const input = useRef<TextInput>(null);

  // Home's search bumps `focus`: put the cursor in the field once the tab is shown.
  useEffect(() => {
    if (explore.focus === 0) return;
    const timer = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [explore.focus]);

  return (
    <View
      className="h-[52px] flex-row items-center gap-3 rounded-full border ps-5 pe-2"
      style={{
        backgroundColor: colors.searchField,
        borderColor: colors.searchFieldEdge,
        boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 18, spreadDistance: -6, color: colors.glassShadow }],
      }}
    >
      <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={19} weight="semibold" tintColor={colors.mark} />
      <TextInput
        ref={input}
        value={explore.text}
        onChangeText={setSearchText}
        onSubmitEditing={submitSearch}
        placeholder={t("market.explore.searchPlaceholder")}
        placeholderTextColor={colors.foregroundMuted}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="never"
        maxLength={120}
        accessibilityLabel={t("market.explore.searchPlaceholder")}
        maxFontSizeMultiplier={1.2}
        className="flex-1 text-left font-sans text-[16px] text-heading"
        style={{ paddingVertical: 0 }}
      />
      {explore.text !== "" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("market.explore.clearSearch")}
          hitSlop={8}
          onPress={() => setSearchText("")}
          className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel" }} size={18} tintColor={colors.foregroundMuted} />
        </Pressable>
      )}
    </View>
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
    <GlassSurface radius={22} className="px-4 py-3.5">
      <View className="flex-row items-center gap-2">
        <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={15} weight="semibold" tintColor={colors.mark} />
        <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-semibold text-[14px] text-heading">
          {t("market.explore.understood")}
        </Text>
      </View>
      <View className="mt-2.5 flex-row flex-wrap gap-1.5">
        {parts.map((part) => (
          <View key={part} className={`h-7 justify-center rounded-full px-3 ${GLASS_LITE}`}>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="font-sans-medium text-[13px] text-heading">
              {part}
            </Text>
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={searchExactWords} className="mt-3 self-start active:opacity-60">
        <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-brand">
          {t("market.explore.exactWords")}
        </Text>
      </Pressable>
    </GlassSurface>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="px-1 text-left font-display text-[24px] leading-[30px] text-heading">
      {children}
    </Text>
  );
}

function NoResultsIcon() {
  const colors = useThemeColors();
  return <SymbolView name={{ ios: "magnifyingglass", android: "search_off" }} size={30} tintColor={colors.mark} />;
}
