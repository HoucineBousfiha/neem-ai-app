import { useUser } from "@clerk/expo";
import { type Href, router, useScrollToTop } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { NeemMark } from "@/components/brand/neem-mark";
import { GlassSurface } from "@/components/glass/glass-surface";
import { DealFlame } from "@/components/market/deal-flame";
import { CATEGORY_TILE_WIDTH, CategoryTile, CategoryTileSkeleton } from "@/components/market/category-tile";
import { useExploreLabels } from "@/components/market/explore-labels";
import { HomeLeaves } from "@/components/market/home-leaves";
import { LocationPin } from "@/components/market/location-pin";
import { CARD_GAP, ProductGrid, ProductGridSkeleton, ProductRail } from "@/components/market/product-card";
import { SearchField } from "@/components/market/search-field";
import { SectionTitle } from "@/components/market/section-title";
import { ShopCard } from "@/components/market/shop-card";
import { TrustStrip } from "@/components/market/trust-strip";
import { HeaderButton } from "@/components/page/page-header";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { FLOATING_TRY_SPACE, FloatingTry, useFloatingTry } from "@/components/simulate/floating-try";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { useSplashDone } from "@/components/splash/animated-splash";
import { ReadyCard } from "@/components/routine/ready-card";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { TabScrollMarker } from "@/components/tabs/tab-scroll-marker";
import { TextTabs } from "@/components/text-tabs";
import { useAccount } from "@/lib/account";
import { shopHref, shopCardData, useCatalog, useFreshOnReturn, useHomeFeed } from "@/lib/marketplace/catalog";
import { useAskCity } from "@/lib/marketplace/ask-city";
import { marketArea, setMarketArea, useEveryCity, useShownCities } from "@/lib/marketplace/city";
import { openCities, useCityNames } from "@/lib/marketplace/city-names";
import { openExplore, type SearchResults } from "@/lib/marketplace/explore";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { useRecentCards } from "@/lib/marketplace/history";
import { useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { useInbox } from "@/lib/notifications/inbox";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { usePlus } from "@/lib/purchases";
import { useRequireAccount } from "@/lib/require-account";
import { useReadyForRoutine } from "@/lib/routine-ready";
import { useToTry } from "@/lib/to-try";
import { everyCity } from "@/shared/marketplace/area";
import { isMarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useTabEntrance } from "@/theme/motion";

const GUTTER = 12;
/** The brand's row, above the search. */
const BRAND_ROW = 50;
/** "Under 200 MAD", Home's budget tab (centimes). */
const BUDGET = 20_000;

type GridTab = "all" | "deals" | "new" | "budget";
const GRID_QUERY: Record<GridTab, string> = { all: "", deals: "&deal=1", new: "&sort=newest", budget: `&max=${BUDGET}` };

/**
 * Home, laid out as shoppers know it from every marketplace: the delivery city and the bell, a search
 * that never leaves the top, the categories, why buying here is safe, the two things only Neem does
 * (see a product on your skin, ask the assistant), then deals, what was viewed before, shops, and a
 * grid of products to scroll through, switched in place by the tabs above it. Open to guests.
 */
export default function Home() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const colors = useThemeColors();
  const tabBarSpace = useTabBarSpace();
  const labels = useExploreLabels();
  const { isSignedIn } = useUser();
  const meta = useMarketplaceMeta();
  const plus = usePlus();
  const requireAccount = useRequireAccount();
  // The footer invites buyers to sell; an account that already runs a shop finds it in Profile.
  const myShop = useMyShop().shop;
  const runsShop = myShop.status === "ready" && myShop.shop !== null;
  // The launch splash covers Home at first: its entrance waits for the splash to lift.
  const revealed = useSplashDone();
  const entrance = useTabEntrance();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const city = useShownCities();
  const places = useCityNames();
  // The first time here, and at the first sign-in: where they are.
  useAskCity(revealed);
  const { state: feed, refresh: refreshFeed } = useHomeFeed(city);
  const [tab, setTab] = useState<GridTab>("all");
  const gridPath = `/api/marketplace/search?ai=0&city=${encodeURIComponent(city)}${GRID_QUERY[tab]}` as const;
  useFreshOnReturn(gridPath);
  const grid = useCatalog<SearchResults>(gridPath);
  const recent = useRecentCards(useEveryCity(), isSignedIn === true);
  // Read as the account, so once it's ready.
  const signedIn = useAccount().state.status === "ready";
  const waiting = useToTry(signedIn);
  const toTry = useFloatingTry(waiting.products);

  const refreshMeta = useRefreshMarketplaceMeta();
  const { refresh: refreshAccount } = useAccount();
  const { reload: reloadInbox } = useInbox();
  const refreshGrid = grid.refresh;
  const refreshHome = useCallback(
    () => Promise.all([refreshFeed(), refreshGrid(), refreshMeta(), refreshAccount(), isSignedIn ? reloadInbox() : null]),
    [refreshFeed, refreshGrid, refreshMeta, refreshAccount, reloadInbox, isSignedIn],
  );
  const { pull, refreshing, refreshControl } = useNeemRefresh(refreshHome);
  // The product tabs stay under the search once the page scrolls past them. Two sticky headers would
  // push each other out, so a twin of the tabs waits there and shows from the moment they line up.
  const scrollY = useSharedValue(0);
  const gridTop = useSharedValue(0);
  const tabsTop = useSharedValue(0);
  const [searchHeight, setSearchHeight] = useState(0);
  const [tabsHeight, setTabsHeight] = useState(0);
  const [pinned, setPinned] = useState(false);
  const isPinned = () => {
    "worklet";
    return tabsTop.get() > 0 && scrollY.get() >= gridTop.get() + tabsTop.get() - searchHeight;
  };
  const pinnedStyle = useAnimatedStyle(() => ({ opacity: isPinned() ? 1 : 0 }));
  useAnimatedReaction(isPinned, (now, before) => {
    if (now !== before) scheduleOnRN(setPinned, now);
  });
  // Over the leaves at first; solid by the time the search reaches the top and products pass under it.
  const headerStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [0, BRAND_ROW], [0, 1], Extrapolation.CLAMP) }));
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
    pull.set(Math.max(0, -event.contentOffset.y));
  });
  const changeTab = (next: GridTab) => {
    setTab(next);
    // Deep in one list, the next one starts from its first product.
    if (pinned) scrollRef.current?.scrollTo({ y: gridTop.get() + tabsTop.get() - searchHeight, animated: false });
  };

  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];
  const listings = feed.status === "ready" ? feed.data : null;
  const askNeem = () => requireAccount((account) => router.push(plus || account.isPro ? "/assistant" : "/paywall"));
  const gridWidth = width - GUTTER * 2;
  // Rails show two cards and a slice of the third, so it reads as "swipe for more".
  const railCard = Math.floor((width - GUTTER - CARD_GAP * 2) / 2.4);
  const shopCard = Math.round(width * 0.62);

  const productTabs = (clear: boolean) => (
    <TextTabs
      clear={clear}
      value={tab}
      onChange={changeTab}
      tabs={[
        { value: "all", label: t("market.home.tabAll") },
        { value: "deals", label: t("market.home.tabDeals"), icon: <DealFlame /> },
        { value: "new", label: t("market.home.tabNew") },
        { value: "budget", label: labels.under(BUDGET) },
      ]}
    />
  );

  return (
    <View className="flex-1 bg-canvas" style={{ paddingTop: insets.top }}>
      <HomeLeaves />
      {/* The status bar's part of the header, solid with it. */}
      <Animated.View pointerEvents="none" className="absolute end-0 start-0 top-0 bg-canvas" style={[{ height: insets.top }, headerStyle]} />
      {revealed && (
        <Animated.View style={[{ flex: 1 }, entrance]}>
          <TabScrollMarker>
            <Animated.ScrollView
              ref={scrollRef}
              className="flex-1"
              onScroll={onScroll}
              scrollEventThrottle={16}
              directionalLockEnabled
              refreshControl={refreshControl}
              stickyHeaderIndices={[1]}
              contentContainerStyle={{ paddingBottom: tabBarSpace + 24 + (toTry.product ? FLOATING_TRY_SPACE : 0) }}
              showsVerticalScrollIndicator={false}
            >
              {/* [0] The brand, the delivery city and the bell, which scroll away. */}
              <View className="flex-row items-center px-4 pe-1" style={{ height: BRAND_ROW }}>
                <PullIndicator pull={pull} refreshing={refreshing} center={8} />
                {/* The lockup never mirrors: mark, then wordmark, in every language. */}
                <View className="flex-row items-center gap-2" style={{ direction: "ltr" }} accessibilityRole="header" accessibilityLabel="Neem">
                  <NeemMark size={28} />
                  <Text maxFontSizeMultiplier={1} className="text-left font-display text-[20px] leading-[26px] tracking-[1.2px] text-wordmark">
                    NEEM
                  </Text>
                </View>
                <View className="flex-1" />
                <CityButton label={places.label} delivery={places.delivery} />
                {isSignedIn ? <NotificationsButton /> : <View className="w-3" />}
              </View>

              {/* [1] The search, always at the top. */}
              <View onLayout={(event) => setSearchHeight(event.nativeEvent.layout.height)}>
                <Animated.View pointerEvents="none" className="absolute inset-0 bg-canvas" style={[{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }, headerStyle]} />
                <View className="px-3 pb-2">
                  <SearchField />
                </View>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} directionalLockEnabled alwaysBounceVertical={false} contentContainerClassName="px-2 pt-3">
                {meta.status === "loading" ? (
                  <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row">
                    {Array.from({ length: Math.ceil(width / CATEGORY_TILE_WIDTH) }, (_, i) => (
                      <CategoryTileSkeleton key={i} />
                    ))}
                  </SkeletonGroup>
                ) : (
                  categories.map((category) => <CategoryTile key={category.id} category={category} onPress={() => openExplore({ category: category.id })} />)
                )}
              </ScrollView>

              <View className="mt-3 px-3">
                <TrustStrip />
              </View>

              <View className="mt-3 flex-row px-3" style={{ gap: CARD_GAP }}>
                <FeatureTile
                  icon={{ ios: "sparkles", android: "auto_awesome" }}
                  title={t("market.home.simulateTile")}
                  body={waiting.products.length > 0 && !toTry.product ? t("seeOnMe.waitingCount", { count: waiting.products.length }) : t("market.home.simulateTileBody")}
                  onPress={() => router.navigate("/simulate")}
                />
                <FeatureTile
                  icon={{ ios: "bubble.left.and.text.bubble.right", android: "chat" }}
                  title={t("market.home.askTile")}
                  body={t("market.home.askTileBody")}
                  onPress={askNeem}
                />
              </View>

              {signedIn && <JustDelivered />}

              {feed.status === "error" && (
                <View className="mt-6 px-3">
                  <Notice title={t("market.home.loadFailed")} action={t("simulationFlow.tryAgain")} onAction={feed.retry} />
                </View>
              )}

              {listings && listings.deals.length > 0 && (
                <View className="mt-6">
                  <View className="px-3">
                    <SectionTitle icon={<DealFlame size={18} />} action={t("market.home.seeAll")} onAction={() => openExplore({ deals: true })}>
                      {t("market.home.deals")}
                    </SectionTitle>
                  </View>
                  <ProductRail products={listings.deals} cardWidth={railCard} gutter={GUTTER} />
                </View>
              )}

              {recent.length > 0 && (
                <View className="mt-6">
                  <View className="px-3">
                    <SectionTitle action={t("market.home.seeAll")} onAction={() => router.push("/browsing-history" as Href)}>
                      {t("market.home.recent")}
                    </SectionTitle>
                  </View>
                  <ProductRail products={recent} cardWidth={railCard} gutter={GUTTER} />
                </View>
              )}

              {listings && listings.shops.length > 0 && (
                <View className="mt-6">
                  <View className="px-3">
                    <SectionTitle action={t("market.home.seeAll")} onAction={() => openExplore({ shops: true })}>
                      {t("market.home.shops")}
                    </SectionTitle>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} directionalLockEnabled alwaysBounceVertical={false} contentContainerStyle={{ gap: CARD_GAP, paddingHorizontal: GUTTER, paddingTop: 8 }}>
                    {listings.shops.map((shop) => (
                      <ShopCard
                        key={shop.slug}
                        shop={shopCardData(shop, locale)}
                        width={shopCard}
                        onPress={() => router.push(shopHref(shop.slug))}
                      />
                    ))}
                  </ScrollView>
                </View>
              )}

              <View className="mt-6" onLayout={(event) => gridTop.set(event.nativeEvent.layout.y)}>
                <View className="px-3">
                  <SectionTitle>{t("market.home.gridTitle")}</SectionTitle>
                </View>
                <View
                  accessibilityElementsHidden={pinned}
                  importantForAccessibility={pinned ? "no-hide-descendants" : "auto"}
                  onLayout={(event) => {
                    tabsTop.set(event.nativeEvent.layout.y);
                    setTabsHeight(event.nativeEvent.layout.height);
                  }}
                >
                  {productTabs(true)}
                </View>
                {/* Always tall enough for the tabs to stay pinned, however short the list is. */}
                <View className="mt-3 px-3" style={{ minHeight: height - insets.top - searchHeight - tabsHeight - tabBarSpace }}>
                  {grid.state.status === "loading" ? (
                    <ProductGridSkeleton width={gridWidth} />
                  ) : grid.state.status === "error" ? (
                    <Notice title={t("market.home.loadFailed")} action={t("simulationFlow.tryAgain")} onAction={grid.state.retry} />
                  ) : grid.state.data.cards.length > 0 ? (
                    <ProductGrid products={grid.state.data.cards} width={gridWidth} />
                  ) : tab === "all" ? (
                    places.everywhere ? (
                      <Notice title={t("market.explore.emptyCategory")} />
                    ) : (
                      <Notice
                        title={t("market.home.emptyTitle", { city: places.shownPlace })}
                        body={t("market.home.emptyBody")}
                        action={t("market.city.showAll")}
                        onAction={() => setMarketArea(everyCity(marketArea()))}
                      />
                    )
                  ) : (
                    <Text maxFontSizeMultiplier={1.3} className="py-10 text-center font-sans text-[15px] text-foreground-muted">
                      {t("market.home.gridEmpty")}
                    </Text>
                  )}
                </View>
              </View>

              {!runsShop && (
                <View className="mt-6 px-3">
                  <SellRow onOpen={() => requireAccount(() => router.push("/my-shop" as Href))} />
                </View>
              )}
            </Animated.ScrollView>
          </TabScrollMarker>
          <Animated.View
            pointerEvents={pinned ? "auto" : "none"}
            accessibilityElementsHidden={!pinned}
            importantForAccessibility={pinned ? "auto" : "no-hide-descendants"}
            style={[{ position: "absolute", top: searchHeight, start: 0, end: 0 }, pinnedStyle]}
          >
            {productTabs(false)}
          </Animated.View>
          <FloatingTry product={toTry.product} count={waiting.products.length} bottom={tabBarSpace + 8} onClose={toTry.close} />
        </Animated.View>
      )}
    </View>
  );
}

/** The cities whose products show ("Casablanca", "3 cities", "All cities"): opens the sheet to choose them. */
function CityButton({ label, delivery }: { label: string; delivery: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("market.city.title")}: ${label}. ${t("market.city.ordersGoTo", { city: delivery })}`}
      hitSlop={4}
      onPress={openCities}
      className="h-11 flex-row items-center gap-1 px-1 active:opacity-60"
    >
      <LocationPin size={17} color={colors.heading} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-left max-w-[130px] font-sans-medium text-[15px] text-heading">
        {label}
      </Text>
      <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={11} weight="semibold" tintColor={colors.foregroundMuted} />
    </Pressable>
  );
}

/** The bell, with a red dot while notifications are unread. */
function NotificationsButton() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { unread } = useInbox();
  return (
    <View>
      <HeaderButton
        icon={{ ios: "bell", android: "notifications" }}
        label={unread > 0 ? t("market.home.notificationsUnread", { count: unread }) : t("market.home.notifications")}
        onPress={() => router.push("/notifications")}
      />
      {unread > 0 && (
        <View pointerEvents="none" className="absolute end-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-canvas" style={{ backgroundColor: colors.danger }} />
      )}
    </View>
  );
}

const DELIVERED_LATELY_MS = 14 * 24 * 60 * 60 * 1000;

/** Delivered these last two weeks and not in the routine yet: invited in, until it is or "Later". */
function JustDelivered() {
  const { products } = useReadyForRoutine();
  const [later, setLater] = useState<readonly string[]>(() => readPreferences().routineLater ?? []);
  const [openedAt] = useState(Date.now);
  const lately = products.filter((product) => openedAt - Date.parse(product.deliveredAt) < DELIVERED_LATELY_MS && !later.includes(product.productId));
  if (lately.length === 0) return null;
  const putOff = () => {
    // The last ones are enough: older deliveries no longer show here.
    const next = [...lately.map((product) => product.productId), ...later].slice(0, 60);
    setLater(next);
    writePreferences({ routineLater: next });
  };
  return (
    <View className="mt-3 px-3">
      <ReadyCard products={lately} onLater={putOff} />
    </View>
  );
}

/** One of the two things only Neem does: a sage tile with a few plain words. */
function FeatureTile({ icon, title, body, onPress }: { icon: SymbolViewProps["name"]; title: string; body: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={body} onPress={onPress} className="flex-1 rounded-[14px] p-3 active:opacity-70" style={{ backgroundColor: colors.marketBadge }}>
      <SymbolView name={icon} size={20} weight="medium" tintColor={colors.mark} />
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} className="mt-2 text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
        {title}
      </Text>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
        {body}
      </Text>
    </Pressable>
  );
}

/** The way in for sellers, after everything there is to buy. */
function SellRow({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onOpen} className="active:opacity-70">
      <GlassSurface radius={14} className="flex-row items-center gap-3 p-4">
        <SymbolView name={{ ios: "storefront", android: "storefront" }} size={24} tintColor={colors.mark} />
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
            {t("market.home.sellTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.25} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
            {t("market.home.sellBody")}
          </Text>
        </View>
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right" }}
          size={14}
          weight="semibold"
          tintColor={colors.foregroundMuted}
          style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
        />
      </GlassSurface>
    </Pressable>
  );
}

/** In place of the listings: they didn't load (with Try again), or no shop delivers to the city yet. */
function Notice({ title, body, action, onAction }: { title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <GlassSurface radius={14} className="items-start gap-1.5 p-4">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
        {title}
      </Text>
      {body ? (
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {body}
        </Text>
      ) : null}
      {action && onAction ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onAction} className="mt-1 active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-mark">
            {action}
          </Text>
        </Pressable>
      ) : null}
    </GlassSurface>
  );
}
