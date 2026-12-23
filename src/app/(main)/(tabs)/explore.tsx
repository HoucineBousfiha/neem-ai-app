import { type Href, router, useLocalSearchParams, useScrollToTop } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, interpolate, interpolateColor, LinearTransition, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { CartButton } from "@/components/market/cart-button";
import { categoryIcon } from "@/components/market/category-icon";
import { CategoryTile, CategoryTileSkeleton } from "@/components/market/category-tile";
import { activeFilters, useExploreLabels } from "@/components/market/explore-labels";
import { FilterChip } from "@/components/market/filter-chip";
import { ProductCard, ProductCardSkeleton, ProductRow, ProductRowSkeleton } from "@/components/market/product-card";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { transcriptStyle, VoiceControls } from "@/components/voice/voice-controls";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { productHref } from "@/lib/marketplace/catalog";
import { useCardCart } from "@/lib/marketplace/cart";
import { setMarketCity, useMarketCity } from "@/lib/marketplace/city";
import {
  applyExploreLink,
  clearFilters,
  clearRecentSearches,
  type ExploreState,
  filterCount,
  forgetSearch,
  searchExactWords,
  searchFor,
  setAllCities,
  setExploreView,
  setFilters,
  setSearchText,
  setSort,
  submitSearch,
  toggleFilter,
  type Understood,
  useExplore,
  useExploreView,
  useRecentSearches,
  useSearchResults,
  useSuggestions,
} from "@/lib/marketplace/explore";
import { useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { type Located, locateCity } from "@/lib/marketplace/locate";
import { useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { useStartSimulation } from "@/lib/start-simulation";
import { useDictation } from "@/lib/use-dictation";
import { pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/** The page's side padding, and the gap between cards and tiles. */
const GUTTER = 16;
const GAP = 12;
/** Category tiles across the screen; the half tile at the edge shows the row scrolls. */
const TILES_IN_VIEW = 4.4;
const TILE_GAP = 10;
/** "Under 200 MAD", the quick price chip (centimes). */
const QUICK_CEILING = 20_000;

/** Lower case without accents, so "creme" finds "Crème" (category suggestions). */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

/**
 * Explore (PLAN.md 7.2), where buyers spend most of their time: search and filters over every product
 * their city can receive, open to guests.
 * - The search bar and the quick filters stick to the top while the results scroll under them.
 * - Tapping the bar opens search: recent and trending searches, then products, brands and categories
 *   suggested as the buyer types. Results follow the words as they type; a sentence that is sent
 *   ("serum for dark spots under 200") is read by Neem into filters, shown with a way back.
 * - The microphone searches by voice, in English, French or Arabic.
 * - "Near you" finds the buyer's city (approximate location, asked once) and puts the shops that
 *   deliver there fastest first.
 * - Results show as a grid or a list. Words, filters and sort are kept while the buyer opens products.
 */
export default function Explore() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const { width, height } = useWindowDimensions();
  const city = useMarketCity();
  const explore = useExplore();
  const view = useExploreView();
  const labels = useExploreLabels();
  const meta = useMarketplaceMeta();
  const refreshMeta = useRefreshMarketplaceMeta();
  const { state, stale, refresh } = useSearchResults(explore, city);
  const favourites = useFavorites();
  const toggleFavourite = useToggleFavorite();
  const cardCart = useCardCart();
  const startSimulation = useStartSimulation();
  const { pull, refreshing, refreshControl } = useNeemRefresh(() => Promise.all([refresh(), refreshMeta()]));

  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const scrollY = useSharedValue(0);
  const headerHeight = useSharedValue(0);
  const [headerAt, setHeaderAt] = useState(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
    pull.set(Math.max(0, -event.contentOffset.y));
  });
  // Once stuck to the top, the search header gets a frosted canvas and a hairline under it.
  const stuck = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [headerHeight.get() - 12, headerHeight.get() + 2], [0, 1], "clamp") }));
  const canvas = colors.canvas;
  const stuckFill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(scrollY.get(), [headerHeight.get() - 12, headerHeight.get() + 2], [`${canvas}00`, canvas]),
  }));

  // Search mode: the field has the cursor; suggestions show instead of the results.
  const [searching, setSearching] = useState(false);
  const input = useRef<TextInput>(null);
  const searchingNow = useRef(false);
  const startSearching = () => {
    searchingNow.current = true;
    setSearching(true);
    // The bar moves up to the top, with the suggestions right under it.
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: headerAt, animated: true }));
    // A field in a sticky header loses the cursor when the header sticks: give it back once the bar has landed.
    setTimeout(() => {
      if (searchingNow.current && !input.current?.isFocused()) input.current?.focus();
    }, 380);
  };
  const stopSearching = () => {
    searchingNow.current = false;
    input.current?.blur();
    Keyboard.dismiss();
    setSearching(false);
  };

  // Voice search: what was said is searched at once.
  const dictation = useDictation((said) => searchFor(said));
  const listening = dictation.status !== "idle";

  // "Near you": the buyer's city from an approximate location, then the shops nearest to it first.
  const [locating, setLocating] = useState(false);
  const [located, setLocated] = useState<Located | null>(null);
  const cities = meta.status === "ready" ? meta.meta.cities : [];
  const cityName = (id: string) => {
    const names = cities.find((entry) => entry.id === id)?.names;
    return names ? pickLocalized(names, labels.locale) : id;
  };
  const toggleNearby = async () => {
    if (explore.sort === "nearby") {
      setSort("relevance");
      setLocated(null);
      return;
    }
    selectionHaptic();
    setLocating(true);
    const result = await locateCity(cities);
    setLocating(false);
    setLocated(result);
    if (result.status === "found") {
      setMarketCity(result.cityId);
      setAllCities(false);
      setSort("nearby");
    }
  };

  // A link with a search (`?q=`, `category`, `brand`, `concern`, `sort`) starts it once it arrives.
  const link = useLocalSearchParams<{ q?: string; category?: string; brand?: string; concern?: string; sort?: string }>();
  const linkKey = [link.q, link.category, link.brand, link.concern, link.sort].join("|");
  useEffect(() => {
    if (linkKey === "||||") return;
    applyExploreLink({ q: link.q, category: link.category, brand: link.brand, concern: link.concern, sort: link.sort });
    // Only when the link itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  // Home's search bumps `focus`: put the cursor in the field once the tab is shown.
  useEffect(() => {
    if (explore.focus === 0) return;
    const timer = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [explore.focus]);

  const cardWidth = Math.floor((width - GUTTER * 2 - GAP) / 2);
  const tileWidth = Math.floor((width - GUTTER - TILE_GAP * Math.floor(TILES_IN_VIEW)) / TILES_IN_VIEW);
  const filtersOn = filterCount(explore);
  const idle = explore.text.trim() === "" && filtersOn === 0;
  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];
  const results = state.status === "ready" ? state.data : null;
  const understood = results?.understood && explore.submitted && !explore.exact ? results.understood : null;

  // The quick chips stand for their own filters; the rest of what is on shows as removable chips.
  const quickPrice = explore.filters.maxPrice === QUICK_CEILING && explore.filters.minPrice === null;
  const chips = activeFilters(explore, labels, { setFilters, toggleFilter, setSort, setAllCities }).filter(
    (chip) => !(chip.key === "deals" || chip.key === "sim" || (chip.key === "sort" && explore.sort === "nearby") || (chip.key === "price" && quickPrice)),
  );

  const openProduct = (slug: string) => router.push(productHref(slug));

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      {/* The status bar's strip takes the stuck header's frosted canvas, so nothing shows through. */}
      <Animated.View pointerEvents="none" style={[{ height: insets.top, backgroundColor: colors.canvas }, stuck]} />
      {/* Starts under the status bar, so the stuck header stays clear of it. */}
      <Animated.ScrollView
        ref={scrollRef}
        className="flex-1"
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={searching ? undefined : refreshControl}
        stickyHeaderIndices={[1]}
        contentContainerStyle={{ paddingTop: 20, paddingBottom: tabBarSpace + 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* [0] The title, which scrolls away. */}
        <View
          onLayout={(event) => {
            const bottom = event.nativeEvent.layout.y + event.nativeEvent.layout.height;
            headerHeight.set(bottom);
            setHeaderAt(bottom);
          }}
        >
          <PullIndicator pull={pull} refreshing={refreshing} center={10} />
          <Animated.View entering={motion.rise(20, 18)} className="flex-row items-center justify-between gap-3 px-5">
            <View className="flex-1">
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[36px] leading-[42px] text-heading">
                {t("market.explore.title")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-body-lg text-foreground-muted">
                {t("market.explore.subtitle")}
              </Text>
            </View>
            <CartButton />
          </Animated.View>
        </View>

        {/* [1] The search bar and quick filters, stuck to the top once the title has gone. */}
        <View>
          {/* The fill sits one level in: the sticky child's own props get frozen by the ScrollView. */}
          <Animated.View style={stuckFill}>
          <Animated.View
            pointerEvents="none"
            style={[{ position: "absolute", bottom: 0, start: 0, end: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }, stuck]}
          />
          <View className="h-3.5" />
          <Animated.View entering={motion.rise(80)} className="px-4">
            {listening ? (
              <VoicePanel dictation={dictation} />
            ) : (
              <View className="flex-row items-center gap-3">
                <View className="flex-1">
                  <SearchBar
                    explore={explore}
                    inputRef={input}
                    onFocus={startSearching}
                    onSubmit={() => {
                      submitSearch();
                      stopSearching();
                    }}
                    onVoice={() => void dictation.start()}
                  />
                </View>
                {searching && (
                  <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}>
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={stopSearching} className="active:opacity-60">
                      <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-brand">
                        {t("market.explore.cancelSearch")}
                      </Text>
                    </Pressable>
                  </Animated.View>
                )}
              </View>
            )}
          </Animated.View>

          {/* Filters, the quick ones, then what else is on: each chip takes its filter off. */}
          {!searching && (
            <Animated.View entering={motion.rise(120)}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4 pb-3 pt-3" keyboardShouldPersistTaps="handled">
                <FilterChip
                  label={filtersOn > 0 ? `${t("market.explore.filters")} · ${filtersOn}` : t("market.explore.filters")}
                  icon={{ ios: "slider.horizontal.3", android: "tune" }}
                  active={filtersOn > 0}
                  onPress={() => router.push("/explore-filters" as Href)}
                />
                <FilterChip
                  label={locating ? t("market.explore.locating") : t("market.explore.nearYou")}
                  icon={{ ios: "location.fill", android: "near_me" }}
                  active={explore.sort === "nearby"}
                  onPress={() => void toggleNearby()}
                />
                <FilterChip label={labels.deals} icon={{ ios: "tag", android: "sell" }} active={explore.filters.deals} onPress={() => setFilters({ deals: !explore.filters.deals })} />
                <FilterChip
                  label={labels.canSimulate}
                  icon={{ ios: "sparkles", android: "auto_awesome" }}
                  active={explore.filters.simulatable}
                  onPress={() => setFilters({ simulatable: !explore.filters.simulatable })}
                />
                <FilterChip
                  label={labels.under(QUICK_CEILING)}
                  active={quickPrice}
                  onPress={() => setFilters(quickPrice ? { minPrice: null, maxPrice: null } : { minPrice: null, maxPrice: QUICK_CEILING })}
                />
                {chips.map((chip) => (
                  <FilterChip key={chip.key} label={chip.label} active={false} removable onPress={chip.remove} />
                ))}
              </ScrollView>
            </Animated.View>
          )}
          {searching && <View className="h-3" />}
          </Animated.View>
        </View>

        {/* [2] Suggestions while searching, else the results. */}
        {searching ? (
          <View className="px-4" style={{ minHeight: height }}>
            <Suggestions
              text={explore.text}
              city={city}
              categoryMatches={
                explore.text.trim().length >= 2
                  ? categories.filter((category) => Object.values(category.names).some((name) => fold(name ?? "").includes(fold(explore.text)))).slice(0, 2)
                  : []
              }
              categoryName={labels.category}
              onSearch={(words) => {
                searchFor(words);
                stopSearching();
              }}
              onBrand={(slug) => {
                setSearchText("");
                setFilters({ brands: [slug] });
                stopSearching();
              }}
              onCategory={(id) => {
                setSearchText("");
                setFilters({ category: id });
                stopSearching();
              }}
              onProduct={(slug) => {
                stopSearching();
                openProduct(slug);
              }}
            />
          </View>
        ) : (
          <View className="px-4">
            {located && located.status !== "found" && (
              <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} className="mt-2">
                <LocationNotice located={located} onDismiss={() => setLocated(null)} />
              </Animated.View>
            )}
            {located?.status === "found" && explore.sort === "nearby" && (
              <Animated.View entering={FadeIn.duration(200)} className="mt-1 flex-row items-center gap-2 px-1">
                <SymbolView name={{ ios: "location.fill", android: "near_me" }} size={13} tintColor={colors.mark} />
                <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[13px] text-foreground-muted">
                  {t("market.explore.locatedIn", { city: cityName(located.cityId) })}
                </Text>
              </Animated.View>
            )}

            {understood && (
              <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} className="mt-3">
                <UnderstoodCard understood={understood} />
              </Animated.View>
            )}

            {idle && (
              <Animated.View entering={motion.rise(160)} className="mt-4">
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

            <View className={idle ? "mt-6" : "mt-3"}>
              <View className="min-h-[36px] flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  {idle ? (
                    <SectionTitle>{t("market.explore.allProducts")}</SectionTitle>
                  ) : results && results.total > 0 ? (
                    <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="px-1 text-left font-sans-medium text-[15px] text-foreground-muted">
                      {t(results.total === 1 ? "market.explore.resultsOne" : "market.explore.resultsMany", { count: results.total })}
                    </Text>
                  ) : null}
                </View>
                {results && results.cards.length > 0 && <ViewToggle />}
              </View>

              {state.status === "loading" ? (
                view === "list" ? (
                  <SkeletonGroup label={t("market.explore.loading")} className="mt-3 gap-2.5">
                    {[0, 1, 2, 3].map((index) => (
                      <ProductRowSkeleton key={index} />
                    ))}
                  </SkeletonGroup>
                ) : (
                  <SkeletonGroup label={t("market.explore.loading")} className="mt-3 flex-row flex-wrap" style={{ gap: GAP }}>
                    {[0, 1, 2, 3].map((index) => (
                      <ProductCardSkeleton key={index} width={cardWidth} />
                    ))}
                  </SkeletonGroup>
                )
              ) : state.status === "error" ? (
                <View className="mt-3">
                  <ErrorState body={t("market.explore.loadFailed")} onRetry={state.retry} />
                </View>
              ) : results && results.cards.length === 0 ? (
                <Animated.View entering={FadeIn.duration(220)}>
                  <GlassSurface radius={26} className="mt-3 items-center px-6 py-8">
                    <SymbolView name={{ ios: "magnifyingglass", android: "search_off" }} size={30} tintColor={colors.mark} />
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
                <View className={view === "list" ? "mt-3" : "mt-3 flex-row flex-wrap"} style={{ gap: view === "list" ? 10 : GAP, opacity: stale ? 0.55 : 1 }}>
                  {results.cards.map((card) => (
                    <Animated.View key={`${view}:${card.offerVariantId}`} layout={LinearTransition.duration(220)} entering={FadeIn.duration(180)}>
                      {view === "list" ? (
                        <ProductRow
                          product={card}
                          favourite={favourites.has(card.slug)}
                          added={cardCart.inCart(card.offerVariantId)}
                          onOpen={() => openProduct(card.slug)}
                          onFavourite={() => toggleFavourite(card.slug)}
                          onSimulate={startSimulation}
                          onAdd={() => cardCart.add(card.offerVariantId)}
                        />
                      ) : (
                        <ProductCard
                          product={card}
                          width={cardWidth}
                          favourite={favourites.has(card.slug)}
                          added={cardCart.inCart(card.offerVariantId)}
                          onOpen={() => openProduct(card.slug)}
                          onFavourite={() => toggleFavourite(card.slug)}
                          onSimulate={startSimulation}
                          onAdd={() => cardCart.add(card.offerVariantId)}
                        />
                      )}
                    </Animated.View>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        )}
      </Animated.ScrollView>
    </View>
  );
}

/**
 * The search field. Results follow as the buyer types (once typing pauses); pressing Search sends the
 * words, which lets Neem read a sentence. With nothing typed, the microphone searches by voice.
 */
function SearchBar({
  explore,
  inputRef,
  onFocus,
  onSubmit,
  onVoice,
}: {
  explore: ExploreState;
  inputRef: React.RefObject<TextInput | null>;
  onFocus: () => void;
  onSubmit: () => void;
  onVoice: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View
      className="h-[52px] flex-row items-center gap-3 rounded-full border ps-5 pe-1.5"
      style={{
        backgroundColor: colors.searchField,
        borderColor: colors.searchFieldEdge,
        boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 18, spreadDistance: -6, color: colors.glassShadow }],
      }}
    >
      <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={19} weight="semibold" tintColor={colors.mark} />
      <TextInput
        ref={inputRef}
        value={explore.text}
        onChangeText={setSearchText}
        onFocus={onFocus}
        onSubmitEditing={onSubmit}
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
      {explore.text !== "" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("market.explore.clearSearch")}
          hitSlop={8}
          onPress={() => setSearchText("")}
          className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel" }} size={18} tintColor={colors.foregroundMuted} />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("market.explore.voiceSearch")}
          hitSlop={6}
          onPress={onVoice}
          className={`h-10 w-10 items-center justify-center rounded-full active:opacity-70 ${GLASS_LITE}`}
        >
          <SymbolView name={{ ios: "mic.fill", android: "mic" }} size={17} tintColor={colors.mark} />
        </Pressable>
      )}
    </View>
  );
}

/** Voice search while it listens: the words as they are heard (or an example), and the voice controls. */
function VoicePanel({ dictation }: { dictation: ReturnType<typeof useDictation> }) {
  const { t } = useTranslation();
  return (
    <Animated.View entering={FadeIn.duration(180)}>
      <GlassSurface radius={26} className="gap-3 px-4 pb-3 pt-4">
        <View className="min-h-[44px] justify-center px-1">
          {dictation.transcript ? (
            <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[17px] leading-[24px] text-heading" style={transcriptStyle(dictation.language)}>
              {dictation.transcript}
            </Text>
          ) : (
            <>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[17px] text-heading">
                {t("market.explore.voiceListening")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] text-foreground-muted">
                {t("market.explore.voiceHint")}
              </Text>
            </>
          )}
        </View>
        <VoiceControls dictation={dictation} />
      </GlassSurface>
    </Animated.View>
  );
}

/**
 * What search offers while the buyer types: the words themselves, matching categories, brands and
 * products. With nothing typed: recent searches, what is trending and the biggest brands.
 */
function Suggestions({
  text,
  city,
  categoryMatches,
  categoryName,
  onSearch,
  onBrand,
  onCategory,
  onProduct,
}: {
  text: string;
  city: string;
  categoryMatches: { id: string; icon: string | null }[];
  categoryName: (id: string) => string;
  onSearch: (words: string) => void;
  onBrand: (slug: string) => void;
  onCategory: (id: string) => void;
  onProduct: (slug: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const recent = useRecentSearches();
  const suggestions = useSuggestions(text, city, true);
  const words = text.trim();

  if (words === "") {
    return (
      <Animated.View entering={FadeIn.duration(160)}>
        {recent.length > 0 && (
          <>
            <View className="mt-2 flex-row items-center justify-between px-1">
              <PanelTitle>{t("market.explore.recentTitle")}</PanelTitle>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={clearRecentSearches} className="active:opacity-60">
                <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-brand">
                  {t("market.explore.clearRecent")}
                </Text>
              </Pressable>
            </View>
            <View className="mt-1">
              {recent.map((entry) => (
                <SuggestionRow
                  key={entry}
                  icon={{ ios: "clock.arrow.circlepath", android: "history" }}
                  label={entry}
                  onPress={() => onSearch(entry)}
                  trailing={
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("market.explore.removeRecent", { query: entry })}
                      hitSlop={10}
                      onPress={() => forgetSearch(entry)}
                      className="h-8 w-8 items-center justify-center active:opacity-60"
                    >
                      <SymbolView name={{ ios: "xmark", android: "close" }} size={11} weight="bold" tintColor={colors.foregroundSubtle} />
                    </Pressable>
                  }
                />
              ))}
            </View>
          </>
        )}
        {suggestions && suggestions.trending.length > 0 && (
          <>
            <View className="mt-5 px-1">
              <PanelTitle>{t("market.explore.trendingTitle")}</PanelTitle>
            </View>
            <View className="mt-2.5 flex-row flex-wrap gap-2">
              {suggestions.trending.map((entry) => (
                <FilterChip key={entry} label={entry} icon={{ ios: "chart.line.uptrend.xyaxis", android: "trending_up" }} active={false} onPress={() => onSearch(entry)} />
              ))}
            </View>
          </>
        )}
        {suggestions && suggestions.brands.length > 0 && (
          <>
            <View className="mt-5 px-1">
              <PanelTitle>{t("market.explore.popularBrands")}</PanelTitle>
            </View>
            <View className="mt-2.5 flex-row flex-wrap gap-2">
              {suggestions.brands.map((brand) => (
                <FilterChip key={brand.slug} label={brand.name} active={false} onPress={() => onBrand(brand.slug)} />
              ))}
            </View>
          </>
        )}
      </Animated.View>
    );
  }

  return (
    <View className="mt-1">
      <SuggestionRow icon={{ ios: "magnifyingglass", android: "search" }} label={t("market.explore.searchFor", { query: words })} strong onPress={() => onSearch(words)} />
      {categoryMatches.map((category) => (
        <SuggestionRow
          key={category.id}
          icon={categoryIcon(category.icon)}
          label={categoryName(category.id)}
          hint={t("market.explore.categoryHint")}
          onPress={() => onCategory(category.id)}
        />
      ))}
      {suggestions?.brands.map((brand) => (
        <SuggestionRow
          key={brand.slug}
          icon={{ ios: "tag", android: "sell" }}
          label={brand.name}
          hint={t(brand.count === 1 ? "market.explore.brandProductsOne" : "market.explore.brandProductsMany", { count: brand.count })}
          onPress={() => onBrand(brand.slug)}
        />
      ))}
      {suggestions?.products.map((product) => (
        <SuggestionRow
          key={product.slug}
          leading={
            <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-[12px]" style={{ backgroundColor: colors.studio }}>
              {product.imagePath ? (
                <Image source={{ uri: imageKitUrl(product.imagePath, { width: 40 }) }} style={{ width: 40, height: 40 }} contentFit="contain" accessible={false} />
              ) : (
                <SymbolView name={categoryIcon(product.icon)} size={18} tintColor={colors.mark} />
              )}
            </View>
          }
          label={product.name}
          hint={product.brand}
          onPress={() => onProduct(product.slug)}
        />
      ))}
    </View>
  );
}

function SuggestionRow({
  icon,
  leading,
  label,
  hint,
  strong = false,
  trailing,
  onPress,
}: {
  icon?: SymbolViewProps["name"];
  leading?: React.ReactNode;
  label: string;
  hint?: string;
  strong?: boolean;
  trailing?: React.ReactNode;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ? `${label}, ${hint}` : label} onPress={onPress}>
      {({ pressed }) => (
        <View className="min-h-[54px] flex-row items-center gap-3 rounded-2xl px-1.5 py-2" style={{ backgroundColor: pressed ? `${colors.heading}0D` : "transparent" }}>
          {leading ?? (
            <View className={`h-10 w-10 items-center justify-center rounded-[12px] ${GLASS_LITE}`}>
              {icon && <SymbolView name={icon} size={16} tintColor={colors.mark} />}
            </View>
          )}
          <View className="flex-1">
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className={`text-left text-[16px] text-heading ${strong ? "font-sans-semibold" : "font-sans-medium"}`}>
              {label}
            </Text>
            {hint && (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                {hint}
              </Text>
            )}
          </View>
          {trailing ?? (
            // An arrow pointing up and back, toward the field; flipped in Arabic.
            <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}>
              <SymbolView name={{ ios: "arrow.up.left", android: "north_west" }} size={13} weight="semibold" tintColor={colors.foregroundSubtle} />
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

/** Why "Near you" couldn't find the city, with the way forward (Settings, or choosing the city). */
function LocationNotice({ located, onDismiss }: { located: Located; onDismiss: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const message =
    located.status === "denied"
      ? t("market.explore.locationDenied")
      : located.status === "outside"
        ? t("market.explore.locationOutside")
        : located.status === "unmatched"
          ? t("market.explore.locationUnmatched")
          : located.status === "unavailable"
            ? t("market.explore.locationUnavailable")
            : t("market.explore.locationFailed");
  return (
    <GlassSurface radius={20} elevated={false} className="px-4 py-3">
      <View className="flex-row gap-2.5">
        <SymbolView name={{ ios: "location.slash", android: "location_off" }} size={16} tintColor={colors.mark} style={{ marginTop: 2 }} />
        <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
          {message}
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
            router.push("/city" as Href);
          }}
          className="active:opacity-60"
        >
          <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-brand">
            {t("market.explore.chooseCity")}
          </Text>
        </Pressable>
        {located.status === "denied" && located.settings && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void Linking.openSettings()} className="active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-brand">
              {t("market.explore.openSettings")}
            </Text>
          </Pressable>
        )}
      </View>
    </GlassSurface>
  );
}

/** Grid of cards or list of rows; the choice is kept on the device. */
function ViewToggle() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const view = useExploreView();
  const option = (value: "grid" | "list", icon: SymbolViewProps["name"], label: string) => {
    const on = view === value;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        hitSlop={4}
        onPress={() => {
          if (on) return;
          selectionHaptic();
          setExploreView(value);
        }}
        className="h-8 w-9 items-center justify-center rounded-full"
        style={on ? { backgroundColor: colors.marketAdd } : undefined}
      >
        <SymbolView name={icon} size={14} weight="semibold" tintColor={on ? colors.onBrand : colors.foregroundMuted} />
      </Pressable>
    );
  };
  return (
    <View className={`flex-row rounded-full p-0.5 ${GLASS_LITE}`}>
      {option("grid", { ios: "square.grid.2x2", android: "grid_view" }, t("market.explore.viewGrid"))}
      {option("list", { ios: "list.bullet", android: "view_list" }, t("market.explore.viewList"))}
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

function PanelTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[13px] uppercase text-foreground-muted">
      {children}
    </Text>
  );
}
