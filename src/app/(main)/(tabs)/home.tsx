import { Image } from "@/components/app-image";
import { useUser } from "@clerk/expo";
import { type Href, router, useScrollToTop } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  FadeOut,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";

import { NeemMark } from "@/components/brand/neem-mark";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { SearchOverlay, type SearchFrom } from "@/components/market/search-overlay";
import { StatusVeil } from "@/components/page/status-veil";
import { CartButton } from "@/components/market/cart-button";
import { CategoryTile, CategoryTileSkeleton } from "@/components/market/category-tile";
import { LocationPin } from "@/components/market/location-pin";
import { ProductCard, ProductCardSkeleton } from "@/components/market/product-card";
import { ShopCard } from "@/components/market/shop-card";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { useSplashDone } from "@/components/splash/animated-splash";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { useAccount } from "@/lib/account";
import { type ListingCard, productHref, shopHref, shopInitials, useHomeFeed } from "@/lib/marketplace/catalog";
import { useCardCart } from "@/lib/marketplace/cart";
import { useMarketCity } from "@/lib/marketplace/city";
import { useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { useInbox } from "@/lib/notifications/inbox";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { usePlus } from "@/lib/purchases";
import { remoteImages } from "@/lib/remote-images";
import { openExplore } from "@/lib/marketplace/explore";
import { useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { useRecentCards } from "@/lib/marketplace/recent";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { useRequireAccount } from "@/lib/require-account";
import { useStartSimulation } from "@/lib/start-simulation";
import { displayFirstName } from "@/lib/user-name";
import { useTabBarScroll } from "@/lib/tab-bar-scroll";
import { TabScrollMarker } from "@/components/tabs/tab-scroll-marker";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion, usePressScale, useTabEntrance } from "@/theme/motion";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";

const GUTTER = 16;
const GAP = 12;

/** "morning" until noon, "afternoon" until 18:00, then "evening". */
const partOfDay = (hour: number) => (hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening");

/**
 * Marketplace Home (design/Home-page-new-vision.png): everything a visitor can do, in sections they
 * can scan top to bottom: the header with the delivery city, a greeting and the search, the Neem Plus
 * banner, categories, popular products, trusted shops, deals, the way into a
 * simulation, brands and new arrivals. Open to guests.
 *
 * The product, shop and brand sections come from GET /api/marketplace/home for the delivery city
 * (demo rows until shops list: npm run db:seed:demo-catalog). Recently viewed comes from the device
 * (and the account, signed in); hearts are the account's favorites.
 */
export default function Home() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const tabBarSpace = useTabBarSpace();
  const { user, isSignedIn } = useUser();
  const meta = useMarketplaceMeta();
  const plus = usePlus();
  const requireAccount = useRequireAccount();
  // The footer invites buyers to sell; an account that already runs a shop finds it in Profile.
  const myShop = useMyShop().shop;
  const runsShop = myShop.status === "ready" && myShop.shop !== null;
  const startSimulation = useStartSimulation();
  // The launch splash covers Home at first: its entrance waits for the splash to lift.
  const revealed = useSplashDone();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const city = useMarketCity();
  const { state: feed, refresh: refreshFeed } = useHomeFeed(city);
  // Pull to refresh: the listings, the cities and categories, the account and the inbox. The header
  // row stays put while the page below is pulled down, and the Neem mark lights up in the space that
  // opens under it.
  const refreshMeta = useRefreshMarketplaceMeta();
  const { refresh: refreshAccount } = useAccount();
  const { reload: reloadInbox } = useInbox();
  const refreshHome = useCallback(
    () => Promise.all([refreshFeed(), refreshMeta(), refreshAccount(), isSignedIn ? reloadInbox() : null]),
    [refreshFeed, refreshMeta, refreshAccount, reloadInbox, isSignedIn],
  );
  const { pull, refreshing, refreshControl } = useNeemRefresh(refreshHome);
  const pinned = useAnimatedStyle(() => ({ transform: [{ translateY: -pull.value }] }));
  const [headerBottom, setHeaderBottom] = useState(0);
  // The sticky bar (quick return): hidden at the top, where the page's own search shows. Past that
  // search it hides while the visitor reads down and slides back as soon as they scroll up.
  const searchBottom = useSharedValue(Number.MAX_SAFE_INTEGER);
  const barShown = useSharedValue(0);
  const lastY = useSharedValue(0);
  const travel = useSharedValue(0);
  const tabBarScroll = useTabBarScroll();
  const entrance = useTabEntrance();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
    pull.set(Math.max(0, -event.contentOffset.y));
    tabBarScroll(event.contentOffset.y, event.contentSize.height, event.layoutMeasurement.height);
    const maxY = Math.max(0, event.contentSize.height - event.layoutMeasurement.height);
    // Ignore the rubber band at both ends, so a bounce doesn't read as a change of direction.
    const y = Math.min(Math.max(event.contentOffset.y, 0), maxY);
    const dy = y - lastY.value;
    lastY.value = y;
    if (dy === 0) return;
    // Distance travelled in the current direction; turning around starts it again.
    travel.value = Math.sign(dy) === Math.sign(travel.value) ? travel.value + dy : dy;
    let target = barShown.value;
    if (y < searchBottom.value - insets.top) target = 0;
    else if (travel.value > 24) target = 0;
    else if (travel.value < -12) target = 1;
    if (target !== barShown.value) barShown.value = target;
  });
  const searchAt = useRef({ group: 0, field: 0 });
  // Search mode: where the tapped field was (Home's own, or the sticky bar's), while it is open.
  const [searchFrom, setSearchFrom] = useState<SearchFrom | null>(null);
  const measureSearch = () => {
    searchBottom.set(searchAt.current.group + searchAt.current.field);
  };
  const favourites = useFavorites();
  const favourite = useToggleFavorite();
  const recent = useRecentCards(city, isSignedIn === true);
  const cardCart = useCardCart();
  // Closing the Neem Plus banner is remembered: it doesn't come back on the next launch.
  const [plusHidden, setPlusHidden] = useState(() => readPreferences().plusBannerHidden === true);
  const hidePlus = () => {
    setPlusHidden(true);
    writePreferences({ plusBannerHidden: true });
  };

  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const name = displayFirstName(user);
  const part = partOfDay(new Date().getHours());
  const greeting = name ? t(`market.home.greeting.${part}Named`, { name }) : t(`market.home.greeting.${part}`);
  const askNeem = () => requireAccount((account) => router.push(plus || account.isPro ? "/assistant" : "/paywall"));
  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];
  const cityNames = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const cityName = cityNames ? pickLocalized(cityNames, locale) : "";
  const listings = feed.status === "ready" ? feed.data : null;
  // Two cards side by side, as in the design; four category tiles across.
  const gridCard = (viewport.width - GUTTER * 2 - GAP) / 2;
  // Rails show two cards and a slice of the third, so it reads as "swipe for more".
  const railCard = Math.floor((viewport.width - GUTTER - GAP * 2) / 2.22);
  const tileWidth = (viewport.width - GUTTER * 2 - 10 * 3) / 4;
  const shopCard = Math.round(viewport.width * 0.62);

  const card = (product: ListingCard, width: number) => (
    <ProductCard
      key={product.slug}
      product={product}
      width={width}
      favourite={favourites.has(product.slug)}
      added={cardCart.inCart(product.offerVariantId)}
      onOpen={() => router.push(productHref(product.slug))}
      onFavourite={() => favourite(product.slug)}
      onSimulate={startSimulation}
      onAdd={() => cardCart.add(product.offerVariantId, product.imagePath)}
    />
  );
  // While the listings load: card-shaped skeletons where the cards will be.
  const cardSkeletons = (width: number, count: number) => (
    <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row flex-wrap" style={{ gap: GAP }}>
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} width={width} />
      ))}
    </SkeletonGroup>
  );

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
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
              contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: tabBarSpace + 24 }}
              showsVerticalScrollIndicator={false}
            >
              <Animated.View
                style={[{ zIndex: 1 }, pinned]}
                onLayout={(event) => setHeaderBottom(event.nativeEvent.layout.y + event.nativeEvent.layout.height)}
              >
                <Animated.View entering={motion.fadeIn} className="flex-row items-center gap-3 px-4">
                  {/* The lockup never mirrors: mark, then wordmark, in every language. */}
                  <View className="flex-1 flex-row items-center gap-2.5" style={{ direction: "ltr" }} accessibilityRole="header" accessibilityLabel="Neem">
                    <NeemMark size={34} />
                    <Text maxFontSizeMultiplier={1} className="font-display text-[24px] leading-[30px] tracking-[1.5px] text-wordmark">
                      NEEM
                    </Text>
                  </View>
                  <CityChip city={cityName} onPress={() => router.push("/city" as Href)} />
                  {isSignedIn && <NotificationsButton />}
                  <CartButton />
                </Animated.View>
              </Animated.View>
              <PullIndicator pull={pull} refreshing={refreshing} center={headerBottom + 8} />

              <View
                className="mt-4 px-4"
                onLayout={(event) => {
                  searchAt.current.group = event.nativeEvent.layout.y;
                  measureSearch();
                }}
              >
                <Animated.View entering={motion.rise(60)}>
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[17px] leading-[22px] text-foreground">
                    {greeting}
                  </Text>
                </Animated.View>
                <Animated.View entering={motion.rise(120, 20)}>
                  <Text
                    accessibilityRole="header"
                    maxFontSizeMultiplier={1.15}
                    className="mt-0.5 text-left font-display text-[31px] leading-[37px] tracking-[-0.3px] text-heading"
                  >
                    {t("market.home.headline")}
                  </Text>
                </Animated.View>

                <Animated.View
                  entering={motion.rise(180)}
                  className="mt-3.5"
                  onLayout={(event) => {
                    searchAt.current.field = event.nativeEvent.layout.y + event.nativeEvent.layout.height;
                    measureSearch();
                  }}
                >
                  <SearchField label={t("market.home.searchPlaceholder")} hidden={searchFrom !== null} onOpen={setSearchFrom} />
                </Animated.View>

                {!plusHidden && (
                  <Animated.View entering={motion.rise(240)} exiting={FadeOut.duration(220)} className="mt-4">
                    <NeemPlusBanner onAsk={askNeem} onClose={hidePlus} />
                  </Animated.View>
                )}
              </View>

              <Animated.View entering={motion.rise(300)} className="mt-6">
                <SectionTitle title={t("market.home.categories")} action={t("market.home.seeAll")} onAction={() => openExplore()} />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  directionalLockEnabled
                  alwaysBounceVertical={false}
                  contentContainerClassName="gap-2.5 px-4 pt-3"
                >
                  {meta.status === "loading" && (
                    <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row gap-2.5">
                      {[0, 1, 2, 3].map((i) => (
                        <CategoryTileSkeleton key={i} compact width={tileWidth} />
                      ))}
                    </SkeletonGroup>
                  )}
                  {categories.map((category) => (
                    <CategoryTile key={category.id} compact category={category} width={tileWidth} onPress={() => openExplore({ category: category.id })} />
                  ))}
                </ScrollView>
              </Animated.View>

              {feed.status === "error" && (
                <View className="mt-7 px-4">
                  <FeedNotice title={t("market.home.loadFailed")} action={t("simulationFlow.tryAgain")} onAction={feed.retry} />
                </View>
              )}
              {listings && listings.popular.length === 0 && (
                <View className="mt-7 px-4">
                  <FeedNotice title={t("market.home.emptyTitle", { city: cityName })} body={t("market.home.emptyBody")} />
                </View>
              )}

              {(feed.status === "loading" || (listings && listings.popular.length > 0)) && (
                <Animated.View entering={motion.rise(360)} className="mt-7">
                  <SectionTitle title={t("market.home.popular")} action={t("market.home.seeAll")} onAction={() => openExplore()} />
                  <Rail snap={railCard + GAP}>{listings ? listings.popular.map((product) => card(product, railCard)) : cardSkeletons(railCard, 3)}</Rail>
                </Animated.View>
              )}

              {recent.length > 0 && (
                <View className="mt-7">
                  <SectionTitle title={t("market.home.recent")} />
                  <Rail snap={railCard + GAP}>{recent.map((product) => card(product, railCard))}</Rail>
                </View>
              )}

              {listings && listings.shops.length > 0 && (
                <View className="mt-7">
                  <SectionTitle title={t("market.home.shops")} action={t("market.home.seeAll")} onAction={() => openExplore()} />
                  <Rail snap={shopCard + GAP}>
                    {listings.shops.map((shop) => (
                      <ShopCard
                        key={shop.slug}
                        shop={{
                          name: shop.name,
                          initials: shopInitials(shop.name),
                          rating: shop.ratingAvg !== null ? shop.ratingAvg / 100 : null,
                          products: shop.productCount,
                          city: shop.city ? pickLocalized(shop.city, locale) : "",
                          verified: shop.verified,
                        }}
                        width={shopCard}
                        onPress={() => router.push(shopHref(shop.slug))}
                      />
                    ))}
                  </Rail>
                </View>
              )}

              {listings && listings.deals.length > 0 && (
                <View className="mt-7">
                  <SectionTitle title={t("market.home.deals")} subtitle={t("market.home.dealsHint")} action={t("market.home.seeAll")} onAction={() => openExplore()} />
                  <Rail snap={railCard + GAP}>{listings.deals.map((product) => card(product, railCard))}</Rail>
                </View>
              )}

              <View className="mt-7 px-4">
                <SimulateCard onStart={startSimulation} />
              </View>

              {listings && listings.brands.length > 0 && (
                <View className="mt-7">
                  <SectionTitle title={t("market.home.brands")} action={t("market.home.seeAll")} onAction={() => openExplore()} />
                  <Rail>
                    {listings.brands.map((brand) => (
                      <BrandChip key={brand.slug} name={brand.name} onPress={() => openExplore({ brand: brand.slug })} />
                    ))}
                  </Rail>
                </View>
              )}

              {(feed.status === "loading" || (listings && listings.newest.length > 0)) && (
                <View className="mt-7">
                  <SectionTitle title={t("market.home.newArrivals")} action={t("market.home.seeAll")} onAction={() => openExplore({ sort: "newest" })} />
                  <View className="flex-row flex-wrap px-4 pt-2.5" style={{ gap: GAP }}>
                    {listings ? listings.newest.map((product) => card(product, gridCard)) : cardSkeletons(gridCard, 2)}
                  </View>
                </View>
              )}

              {!runsShop && (
                <View className="mt-9 px-4">
                  <SellCard onOpen={() => requireAccount(() => router.push("/my-shop" as Href))} />
                </View>
              )}
            </Animated.ScrollView>
          </TabScrollMarker>
        </Animated.View>
      )}
      <StatusVeil scrollY={scrollY} />
      {revealed && <StickyBar shown={barShown} signedIn={isSignedIn === true} searching={searchFrom !== null} onSearch={setSearchFrom} />}
      {searchFrom && <SearchOverlay from={searchFrom} onClose={() => setSearchFrom(null)} />}
    </View>
  );
}

const BAR_HEIGHT = 60;

/**
 * Home's sticky bar: full-bleed glass under the status bar with the Neem mark, a compact search and
 * the bell. `shown` (0 or 1) is driven by the scroll; the bar slides down from above the screen.
 */
function StickyBar({ shown, signedIn, searching, onSearch }: { shown: SharedValue<number>; signedIn: boolean; searching: boolean; onSearch: (from: SearchFrom) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const hiddenY = -(BAR_HEIGHT + insets.top + 16);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(shown.value ? 0 : hiddenY, { duration: shown.value ? 260 : 200 }) }],
  }));
  return (
    <Animated.View
      className="absolute start-0 end-0 top-0"
      style={[{ paddingTop: insets.top, height: BAR_HEIGHT + insets.top }, style]}
    >
      <GlassSurface radius={0} style={[StyleSheet.absoluteFill, { start: -1, end: -1 }]} />
      <View pointerEvents="none" className="absolute bottom-0 start-0 end-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
      <View className="flex-1 flex-row items-center gap-3 px-4">
        <View accessible accessibilityLabel="Neem">
          <NeemMark size={28} />
        </View>
        <View className="flex-1">
          <SearchField compact label={t("market.home.searchPlaceholder")} hidden={searching} onOpen={onSearch} />
        </View>
        {signedIn && <NotificationsButton plain />}
        <CartButton plain />
      </View>
    </Animated.View>
  );
}

/** A horizontal row of cards that runs edge to edge, aligned with the page's margins. */
function Rail({ children, snap }: { children: React.ReactNode; /** Card width plus gap: each swipe settles on a card. */ snap?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // One direction per swipe: sideways moves the rail, up and down moves the page.
      directionalLockEnabled
      alwaysBounceVertical={false}
      snapToInterval={snap}
      snapToAlignment="start"
      disableIntervalMomentum
      decelerationRate={snap ? "fast" : "normal"}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 12 }}
    >
      {children}
    </ScrollView>
  );
}

/** Where orders are delivered: the city chip in the header (picked at checkout for now). */
function CityChip({ city, onPress }: { city: string; onPress: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("market.home.deliverTo", { city })} hitSlop={6} onPress={onPress}>
      {({ pressed }) => (
        <View className="h-10 flex-row items-center gap-1.5 px-1" style={{ opacity: pressed ? 0.6 : 1 }}>
          <LocationPin size={20} color={colors.heading} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="max-w-[120px] font-sans-medium text-[15px] text-foreground">
            {city}
          </Text>
          <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={11} weight="semibold" tintColor={colors.foregroundMuted} />
        </View>
      )}
    </Pressable>
  );
}

/** A brand as a round monogram with its name under it. */
function BrandChip({ name, onPress }: { name: string; onPress: () => void }) {
  const initials = name
    .split(/[\s-]+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} className="w-[84px] items-center gap-1.5">
      {({ pressed }) => (
        <>
          <View className={`h-[64px] w-[64px] items-center justify-center rounded-full ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
            <Text maxFontSizeMultiplier={1} className="font-display text-[20px] text-heading">
              {initials}
            </Text>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className="font-sans-medium text-[12px] text-foreground">
            {name}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** The bell at the header's end, on round Liquid Glass, with a red light while notifications are unread. */
/** The bell with its unread dot. `plain` drops the glass, for the sticky bar (no glass on glass). */
function NotificationsButton({ plain = false }: { plain?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { unread } = useInbox();
  const label = unread > 0 ? t("market.home.notificationsUnread", { count: unread }) : t("market.home.notifications");
  return (
    <View>
      {plain ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          hitSlop={8}
          onPress={() => router.push("/notifications")}
          className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView name={{ ios: "bell", android: "notifications" }} size={22} tintColor={colors.heading} />
        </Pressable>
      ) : (
        <GlassIconButton
          icon={{ ios: "bell", android: "notifications" }}
          label={label}
          size={44}
          onPress={() => router.push("/notifications")}
        />
      )}
      {unread > 0 && (
        <View
          pointerEvents="none"
          className="absolute end-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-canvas"
          style={{ backgroundColor: colors.danger }}
        />
      )}
    </View>
  );
}

/** Looks like a search field; opens Explore, where the search happens. */
/**
 * Home's search field. It doesn't navigate: it hands its place on screen to Home's search mode
 * (SearchOverlay), whose real field starts right over it and glides up, and it hides meanwhile. It
 * looks just like that field (Explore's), microphone included, so the hand-over can't be seen.
 */
function SearchField({
  label,
  onOpen,
  hidden = false,
  compact = false,
}: {
  label: string;
  onOpen: (from: SearchFrom) => void;
  hidden?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const box = useRef<View>(null);
  const open = (voice: boolean) => box.current?.measureInWindow((x, y, width, height) => onOpen({ x, y, width, height, voice }));
  return (
    <Pressable accessibilityRole="search" accessibilityLabel={label} onPress={() => open(false)}>
      <View
        ref={box}
        className={`flex-row items-center rounded-full border ${compact ? "h-11 gap-2.5 px-4" : "h-[52px] gap-3 ps-5 pe-1.5"}`}
        style={{
          opacity: hidden ? 0 : 1,
          backgroundColor: colors.searchField,
          borderColor: colors.searchFieldEdge,
          boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 18, spreadDistance: -6, color: colors.glassShadow }],
        }}
      >
        <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={compact ? 18 : 19} weight="semibold" tintColor={colors.mark} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className={`flex-1 text-left font-sans text-foreground-muted ${compact ? "text-[15px]" : "text-[16px]"}`}>
          {label}
        </Text>
        {!compact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("market.explore.voiceSearch")}
            hitSlop={6}
            onPress={() => open(true)}
            className={`h-10 w-10 items-center justify-center rounded-full active:opacity-70 ${GLASS_LITE}`}
          >
            <SymbolView name={{ ios: "mic.fill", android: "mic" }} size={17} tintColor={colors.mark} />
          </Pressable>
        )}
      </View>
    </Pressable>
  );
}

/**
 * "Meet Neem Plus" as in the design: a sage card with the sparkle beside the title, a small dark
 * "Ask Neem" pill, and the woman-among-leaves art on the end side, blended into the card. In Arabic
 * the art moves to the left and turns to face the text.
 */
function NeemPlusBanner({ onAsk, onClose }: { onAsk: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale(0.96);
  const { width } = useWindowDimensions();
  const { colorScheme } = useColorScheme();
  const height = 126;
  // The face side of the art, about 55% of the card; the text keeps the rest.
  const artWidth = Math.round((width - 32) * 0.55);
  const rtl = I18nManager.isRTL;
  return (
    <View
      className="overflow-hidden rounded-[24px] border"
      style={{
        height,
        backgroundColor: colors.plusBanner,
        borderColor: `${colors.plusHoney}66`,
        boxShadow: [{ offsetX: 0, offsetY: 10, blurRadius: 26, spreadDistance: -12, color: colors.glassShadow }],
      }}
    >
      <View
        pointerEvents="none"
        className="absolute bottom-0 end-0 top-0"
        style={{ width: artWidth }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Image
          source={remoteImages.plusBannerArt(height * (972 / 576), colorScheme === "dark" ? "dark" : "light")}
          style={{ width: artWidth, height, transform: [{ scaleX: rtl ? -1 : 1 }] }}
          contentFit="cover"
          contentPosition="right"
          cachePolicy="memory-disk"
        />
        {/* Melts the art's edge into the card, so it reads as one illustration. */}
        <View
          className="absolute bottom-0 start-0 top-0 w-[26%]"
          style={{
            experimental_backgroundImage: `linear-gradient(${rtl ? 270 : 90}deg, ${colors.plusBanner} 0%, ${colors.plusBanner}00 100%)`,
          }}
        />
      </View>

      {/* A warm honey light in the top corner: the gold of Neem Plus over the forest card. */}
      <View
        pointerEvents="none"
        className="absolute inset-0"
        style={{ experimental_backgroundImage: `radial-gradient(ellipse 70% 90% at ${rtl ? "100%" : "0%"} 0%, ${colors.plusHoney}2E 0%, ${colors.plusHoney}00 100%)` }}
      />

      <View className="flex-1 px-4 py-3">
        <View className="max-w-[56%] flex-1 justify-between">
          <View className="items-start">
            <NeemPlusLockup size="xs" />
            <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="mt-1 text-left font-sans text-[13px] leading-[18px] text-foreground">
              {t("market.home.plusBody")}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("market.home.plusCta")}
            onPress={onAsk}
            onPressIn={press.onPressIn}
            onPressOut={press.onPressOut}
            className="self-start"
          >
            <Animated.View
              style={[
                press.style,
                {
                  borderColor: `${colors.plusHoney}8C`,
                  experimental_backgroundImage: `linear-gradient(180deg, ${colors.plusBannerCta} 0%, ${colors.plusBannerCtaDeep} 100%)`,
                },
              ]}
              className="h-8 flex-row items-center gap-1.5 rounded-full border px-3.5"
            >
              <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[13px] text-on-brand">
                {t("market.home.plusCta")}
              </Text>
              <View style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }}>
                <SymbolView name={{ ios: "arrow.right", android: "arrow_forward" }} size={13} weight="semibold" tintColor={colors.onBrand} />
              </View>
            </Animated.View>
          </Pressable>
        </View>
      </View>

      <View className="absolute end-2.5 top-2.5">
        <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("market.home.plusHide")} size={30} onPress={onClose} />
      </View>
    </View>
  );
}

/** The way into a simulation, as one compact row: tap anywhere on it. */
function SimulateCard({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("market.home.simulateCta")} accessibilityHint={t("market.home.simulateBody")} onPress={onStart}>
      {({ pressed }) => (
        <GlassSurface radius={24} className="flex-row items-center gap-3.5 p-4" style={{ opacity: pressed ? 0.85 : 1 }}>
          <View
            className="h-[52px] w-[52px] items-center justify-center rounded-full"
            style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
          >
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={22} tintColor={colors.onBrand} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[19px] leading-[24px] text-heading">
              {t("market.home.simulateTitle")}
            </Text>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t("market.home.simulateBody")}
            </Text>
          </View>
          {/* A forward chevron: flips in Arabic. */}
          <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}>
            <SymbolView name={{ ios: "chevron.right", android: "chevron_right" }} size={15} weight="semibold" tintColor={colors.foregroundMuted} />
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

/** In place of the listings: they didn't load (with Try again), or no shop delivers to the city yet. */
/** Home's footer (PLAN.md 7.2): the way in for sellers, after everything there is to buy. */
function SellCard({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={24} className="flex-row items-center gap-4 p-5">
      <View className="h-12 w-12 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
        <SymbolView name={{ ios: "storefront", android: "storefront" }} size={22} tintColor={colors.mark} />
      </View>
      <View className="flex-1 items-start">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[19px] leading-[24px] text-heading">
          {t("market.home.sellTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.25} className="mt-1 text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
          {t("market.home.sellBody")}
        </Text>
        <CardAction label={t("market.myShop.open")} onPress={onOpen} />
      </View>
    </GlassSurface>
  );
}

/** A card's own action (inside a glass card, so no glass of its own): a pale sage capsule with an arrow. */
function CardAction({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="mt-3 flex-row items-center gap-1.5 rounded-full px-4 py-2.5 active:opacity-70"
      style={{ backgroundColor: colors.marketSoftButton }}
    >
      <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-heading">
        {label}
      </Text>
      <SymbolView
        name={{ ios: "arrow.right", android: "arrow_forward" }}
        size={13}
        weight="semibold"
        tintColor={colors.heading}
        style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
      />
    </Pressable>
  );
}

function FeedNotice({ title, body, action, onAction }: { title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <GlassSurface radius={24} className="items-start gap-2 p-5">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[19px] leading-[24px] text-heading">
        {title}
      </Text>
      {body ? (
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {body}
        </Text>
      ) : null}
      {action && onAction ? (
        <CardAction label={action} onPress={onAction} />
      ) : null}
    </GlassSurface>
  );
}

function SectionTitle({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center justify-between gap-3 px-4">
      <View className="shrink">
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[22px] leading-[28px] text-heading">
          {title}
        </Text>
        {subtitle ? (
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action && onAction ? (
      <Pressable accessibilityRole="button" accessibilityLabel={action} hitSlop={10} onPress={onAction}>
        {({ pressed }) => (
          <View className="flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
            <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[14px] text-mark">
              {action}
            </Text>
            {/* A forward arrow: flips in Arabic. */}
            <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}>
              <SymbolView name={{ ios: "arrow.right", android: "arrow_forward" }} size={15} weight="medium" tintColor={colors.mark} />
            </View>
          </View>
        )}
      </Pressable>
      ) : null}
    </View>
  );
}
