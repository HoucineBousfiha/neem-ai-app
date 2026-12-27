import { Image } from "@/components/app-image";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { type SharedValue, useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { CartButton } from "@/components/market/cart-button";
import { DealFlame } from "@/components/market/deal-flame";
import { FollowButton } from "@/components/market/follow-button";
import { LocationPin } from "@/components/market/location-pin";
import { gridCardWidth, ProductGrid, ProductGridSkeleton, ProductRail } from "@/components/market/product-card";
import { ReportFlag } from "@/components/market/report-flag";
import { SearchButton } from "@/components/market/search-field";
import { SectionTitle } from "@/components/market/section-title";
import { BackButton, COLLAPSING_BAR_HEIGHT, CollapsingBar } from "@/components/page/collapsing-bar";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { StickyActionBar } from "@/components/page/sticky-action-bar";
import { PullIndicator, PullStretch, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { shopInitials, type ShopDetail, useShop } from "@/lib/marketplace/catalog";
import { noteShopViewed } from "@/lib/marketplace/history";
import { useMessageShop } from "@/lib/marketplace/message-shop";
import { useMarketCity } from "@/lib/marketplace/city";
import { openDeliveryCity } from "@/lib/marketplace/city-names";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { formatMad, isMarketLocale, type MarketLocale, pickLocalized, RETURN_WINDOW_DAYS, splitDeals, telUrl, whatsappUrl } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const GUTTER = 16;
const AVATAR = 84;

/**
 * A shop's page (PLAN.md 7.6): who they are (logo, name, Verified badge, rating, city, bio), Call and
 * WhatsApp, where they deliver and for how much (the buyer's city first), the return policy, and
 * their deals, then everything else they sell at their own price. Open to guests.
 */
export default function ShopScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { state, refresh } = useShop(slug);
  // A shop that opened joins the browsing history.
  const visited = state.status === "ready" ? state.data.slug : null;
  useEffect(() => {
    if (visited) noteShopViewed(visited);
  }, [visited]);
  const { pull, refreshing, refreshControl } = useNeemRefresh(refresh);

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      {state.status === "ready" ? (
        <ShopView shop={state.data} pull={pull} refreshControl={refreshControl}>
          <PullIndicator pull={pull} refreshing={refreshing} center={insets.top + COLLAPSING_BAR_HEIGHT + 32} over />
        </ShopView>
      ) : (
        <>
          {state.status === "error" ? (
            <View className="flex-1 justify-center px-6">
              <GlassSurface radius={16} className="items-start gap-2 p-6">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
                  {state.notFound ? t("market.shopPage.notFoundTitle") : t("market.shopPage.loadFailed")}
                </Text>
                {state.notFound ? (
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
                    {t("market.shopPage.notFoundBody")}
                  </Text>
                ) : null}
                <View className="mt-3">
                  <PrimaryButton
                    compact
                    label={state.notFound ? t("market.product.backHome") : t("simulationFlow.tryAgain")}
                    onPress={state.notFound ? () => router.replace("/home") : state.retry}
                  />
                </View>
              </GlassSurface>
            </View>
          ) : (
            <ShopSkeleton />
          )}
          <View pointerEvents="box-none" className="absolute start-0 end-0 top-0 flex-row px-4" style={{ paddingTop: insets.top + 8 }}>
            <BackButton />
          </View>
        </>
      )}
    </View>
  );
}

function ShopView({
  shop,
  pull,
  refreshControl,
  children,
}: {
  shop: ShopDetail;
  pull: SharedValue<number>;
  refreshControl: ReturnType<typeof useNeemRefresh>["refreshControl"];
  children: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const city = useMarketCity();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const count = (value: number) => new Intl.NumberFormat(locale === "ar" ? "ar-MA" : locale).format(value);

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    pull.set(Math.max(0, -event.contentOffset.y));
    scrollY.set(event.contentOffset.y);
  });
  // A cover deserves room; without one the band only frames the logo.
  const heroHeight = insets.top + (shop.coverPath ? 170 : 124);

  const [allCities, setAllCities] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const meta = useMarketplaceMeta();

  const bio = pickLocalized(shop.bio, locale);
  const rating = shop.ratingAvg !== null ? (shop.ratingAvg / 100).toFixed(1) : null;
  const here = shop.zones.find((zone) => zone.cityId === city);
  const cityNames = here?.names ?? (meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined);
  const buyerCity = cityNames ? pickLocalized(cityNames, locale) : "";
  const eta = (days: number | null) => (days ? (days <= 1 ? t("market.product.etaOne") : t("market.product.etaMany", { count: days })) : null);
  // The categories it sells in, in the marketplace's order, for the filter chips (only when there are several).
  const categories =
    meta.status === "ready"
      ? meta.meta.categories.filter((entry) => shop.products.some((card) => card.categoryId === entry.id))
      : [];
  // Not delivered here: its cards say where they go, in place of the cart.
  const cards = here ? shop.products : shop.products.map((card) => ({ ...card, cities: shop.zones.map((zone) => zone.cityId) }));
  const { deals, others } = splitDeals(cards);
  // "All" leaves out the deals just above it; a category shows everything in it.
  const shown = category ? cards.filter((card) => card.categoryId === category) : others;
  // Where Call / WhatsApp end in the scroll content: past that (under the top bar) they come back in
  // the sticky bar at the bottom, so the shop stays one tap away while the visitor browses.
  const message = useMessageShop(shop);
  const hasContact = Boolean(message || shop.phone || shop.whatsapp);
  const [headerY, setHeaderY] = useState<number>();
  const [contactEnd, setContactEnd] = useState<number>();
  const contactReveal = headerY !== undefined && contactEnd !== undefined ? headerY + contactEnd - insets.top - COLLAPSING_BAR_HEIGHT : undefined;
  const contacts = (
    <>
      {message ? (
        <ContactButton
          icon={{ ios: "bubble.left.fill", android: "chat_bubble" }}
          label={t("market.chat.message")}
          a11y={t("market.chat.messageShop", { shop: shop.name })}
          onPress={() => message()}
        />
      ) : null}
      {shop.phone ? (
        <ContactButton
          icon={{ ios: "phone.fill", android: "call" }}
          label={t("market.shopPage.call")}
          a11y={t("market.shopPage.callShop", { shop: shop.name })}
          onPress={() => Linking.openURL(telUrl(shop.phone!))}
        />
      ) : null}
      {shop.whatsapp ? (
        <ContactButton
          icon={{ ios: "message.fill", android: "chat" }}
          label={t("market.shopPage.whatsapp")}
          a11y={t("market.shopPage.whatsappShop", { shop: shop.name })}
          onPress={() => Linking.openURL(whatsappUrl(shop.whatsapp!))}
        />
      ) : null}
    </>
  );
  const pickCategory = (id: string | null) => {
    if (id === category) return;
    selectionHaptic();
    setCategory(id);
  };

  return (
    <>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} refreshControl={refreshControl} contentContainerStyle={{ paddingBottom: insets.bottom + (hasContact ? 120 : 48) }} showsVerticalScrollIndicator={false}>
        {/* The cover, or a plain sage band while the shop has none. */}
        <PullStretch pull={pull} height={heroHeight} style={{ backgroundColor: colors.marketBadge }}>
          {shop.coverPath ? (
            <Image source={{ uri: imageKitUrl(shop.coverPath, { width: viewport.width }) }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
          ) : null}
        </PullStretch>

        <Animated.View
          entering={motion.rise(40)}
          className="px-4"
          style={{ marginTop: -AVATAR / 2 }}
          onLayout={(event) => setHeaderY(event.nativeEvent.layout.y)}
        >
          <View className="flex-row items-end justify-between">
            <View className="rounded-full p-1" style={{ backgroundColor: colors.canvas }}>
              {shop.logoPath ? (
                <Image
                  source={{ uri: imageKitUrl(shop.logoPath, { width: AVATAR * 2 }) }}
                  style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2 }}
                  contentFit="cover"
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <View
                  className="items-center justify-center rounded-full"
                  style={{ width: AVATAR, height: AVATAR, backgroundColor: colors.brand }}
                >
                  <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[22px] text-on-brand">
                    {shopInitials(shop.name)}
                  </Text>
                </View>
              )}
            </View>
            <FollowButton shop={shop} />
          </View>

          <View className="mt-3 flex-row items-center gap-1.5">
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.15} className="shrink text-left font-sans-semibold text-[22px] leading-[29px] text-heading">
              {shop.name}
            </Text>
            {shop.verified ? (
              <View accessible accessibilityLabel={t("market.shop.verified")}>
                <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={20} tintColor={colors.mark} />
              </View>
            ) : null}
          </View>
          <View className="mt-1 flex-row items-center justify-between gap-3">
            {shop.city ? (
              <View className="shrink flex-row items-center gap-1">
                <LocationPin size={14} color={colors.foregroundMuted} />
                <Text maxFontSizeMultiplier={1.2} className="shrink text-left font-sans text-[14px] text-foreground-muted">
                  {pickLocalized(shop.city, locale)}
                </Text>
              </View>
            ) : null}
            <ReportFlag target={{ kind: "shop", subject: shop.slug, label: shop.name }} />
          </View>

          {bio ? (
            <Text maxFontSizeMultiplier={1.3} className="mt-2.5 text-left font-sans text-[15px] leading-[22px] text-foreground">
              {bio}
            </Text>
          ) : null}

          {/* What a buyer weighs before trusting a shop, at a glance: rating, range, delivery to them. */}
          <View className={`mt-4 flex-row items-stretch rounded-[14px] py-3 ${GLASS_LITE}`}>
            <Stat
              value={rating ?? t("market.shopPage.statNew")}
              icon={rating ? { ios: "star.fill", android: "star" } : undefined}
              iconColor={colors.plusHoney}
              label={
                rating
                  ? shop.ratingCount === 1
                    ? t("market.shopPage.reviewsOne")
                    : t("market.shopPage.reviewsMany", { count: count(shop.ratingCount) })
                  : t("market.shopPage.noReviews")
              }
            />
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
            <Stat value={count(shop.products.length)} label={t("market.shopPage.products")} />
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
            <Stat
              value={
                here
                  ? here.etaDays
                    ? here.etaDays <= 1
                      ? t("market.shopPage.etaOneShort")
                      : t("market.shopPage.etaManyShort", { count: here.etaDays })
                    : here.fee === 0
                      ? t("market.product.deliveryFreeShort")
                      : formatMad(here.fee, locale)
                  : t("market.shopPage.statNoDelivery")
              }
              muted={!here}
              label={t("market.shopPage.statTo", { city: buyerCity })}
            />
          </View>


          {hasContact ? (
            <View className="mt-5 flex-row gap-2.5" onLayout={(event) => setContactEnd(event.nativeEvent.layout.y + event.nativeEvent.layout.height)}>
              {contacts}
            </View>
          ) : null}
        </Animated.View>

        {/* Delivery and returns: what a buyer wants settled before they shop here. */}
        <Animated.View entering={motion.rise(100)} className="mt-6 px-4">
          <GlassSurface radius={16} className="p-4">
            <InfoRow icon={{ ios: "shippingbox", android: "local_shipping" }} title={t("market.shopPage.delivery")}>
              {here ? (
                <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground">
                  {here.fee === 0
                    ? t("market.product.deliveryFree", { city: buyerCity })
                    : t("market.product.deliveryFee", { city: buyerCity, fee: formatMad(here.fee, locale) })}
                  {eta(here.etaDays) ? ` · ${eta(here.etaDays)}` : ""}
                </Text>
              ) : null}
              {!here ? (
                <View className="gap-1">
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground">
                    {t("market.product.noDelivery", { city: buyerCity })}
                  </Text>
                  <Pressable accessibilityRole="button" hitSlop={6} onPress={() => openDeliveryCity(shop.zones.map((zone) => zone.cityId))} className="self-start">
                    {({ pressed }) => (
                      <View className="flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
                        <LocationPin size={13} color={colors.mark} />
                        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[13px] text-mark">
                          {t("market.shopPage.changeCity")}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              ) : null}
              {here && here.freeOver !== null && here.fee > 0 ? (
                <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
                  {t("market.shopPage.freeOverLine", { amount: formatMad(here.freeOver, locale) })}
                </Text>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: allCities }} hitSlop={6} onPress={() => setAllCities((on) => !on)} className="mt-1 self-start">
                {({ pressed }) => (
                  <View className="flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
                    <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-mark">
                      {shop.zones.length === 1 ? t("market.shopPage.zonesOne") : t("market.shopPage.zonesMany", { count: shop.zones.length })}
                    </Text>
                    <SymbolView
                      name={{ ios: allCities ? "chevron.up" : "chevron.down", android: allCities ? "expand_less" : "expand_more" }}
                      size={10}
                      weight="bold"
                      tintColor={colors.mark}
                    />
                  </View>
                )}
              </Pressable>
              {allCities && (
                <View className="mt-2 gap-1.5">
                  {shop.zones.map((zone) => (
                    <View key={zone.cityId} className="flex-row items-center justify-between gap-3">
                      <Text maxFontSizeMultiplier={1.3} className={`shrink text-left text-[14px] ${zone.cityId === city ? "font-sans-semibold text-heading" : "font-sans text-foreground"}`}>
                        {pickLocalized(zone.names, locale)}
                      </Text>
                      <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] text-foreground-muted">
                        {zone.fee === 0 ? t("market.product.deliveryFreeShort") : formatMad(zone.fee, locale)}
                        {eta(zone.etaDays) ? ` · ${eta(zone.etaDays)}` : ""}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </InfoRow>
            <View className="my-4" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
            <InfoRow icon={{ ios: "arrow.uturn.backward", android: "undo" }} title={t("market.shopPage.returns")}>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[14px] leading-[20px] text-foreground">
                {t("market.shopPage.returnsBody", { days: RETURN_WINDOW_DAYS })}
              </Text>
            </InfoRow>
          </GlassSurface>
        </Animated.View>

        {deals.length > 0 && (
          <View className="mt-8">
            <View className="px-4">
              <SectionTitle icon={<DealFlame size={18} />}>{t("market.explore.deals")}</SectionTitle>
            </View>
            <ProductRail products={deals} cardWidth={gridCardWidth(viewport.width - GUTTER * 2)} gutter={GUTTER} hideShop />
          </View>
        )}

        {/* Everything on sale at once: the deals above are the whole shop. */}
        {(others.length > 0 || deals.length === 0) && (
          <View className="mt-8 px-4">
            <SectionTitle>{t(deals.length > 0 && !category ? "market.shopPage.otherProducts" : "market.shopPage.products")}</SectionTitle>
            {categories.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                directionalLockEnabled
                alwaysBounceVertical={false}
                className="-mx-4 mt-3"
                contentContainerClassName="gap-2 px-4"
              >
                <FilterChip label={t("market.shopPage.all")} active={category === null} onPress={() => pickCategory(null)} />
                {categories.map((entry) => (
                  <FilterChip key={entry.id} label={pickLocalized(entry.names, locale)} active={category === entry.id} onPress={() => pickCategory(entry.id)} />
                ))}
              </ScrollView>
            )}
            {shop.products.length === 0 ? (
              <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
                {t("market.shopPage.noProducts")}
              </Text>
            ) : (
              <View className="mt-3">
                <ProductGrid products={shown} width={viewport.width - GUTTER * 2} hideShop />
              </View>
            )}
          </View>
        )}
      </Animated.ScrollView>
      {/* The refresh badge, over the cover that stretches with the pull. */}
      {children}

      {hasContact ? (
        <StickyActionBar scrollY={scrollY} reveal={contactReveal}>
          {contacts}
        </StickyActionBar>
      ) : null}

      <CollapsingBar scrollY={scrollY} reveal={heroHeight - insets.top - COLLAPSING_BAR_HEIGHT + AVATAR / 2} title={shop.name} end={<View className="flex-row gap-2"><SearchButton /><CartButton /></View>} />
    </>
  );
}

/** One figure in the stats row: a value (with an optional icon) over what it counts. */
function Stat({ value, label, icon, iconColor, muted = false }: { value: string; label: string; icon?: SymbolViewProps["name"]; iconColor?: string; muted?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${value}, ${label}`} className="flex-1 items-center justify-center gap-0.5 px-2">
      <View className="flex-row items-center gap-1">
        {icon ? <SymbolView name={icon} size={13} tintColor={iconColor} /> : null}
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} className={`text-left font-sans-semibold text-[17px] ${muted ? "text-foreground-muted" : "text-heading"}`}>
          {value}
        </Text>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} className="text-center font-sans text-[12px] text-foreground-muted">
        {label}
      </Text>
    </View>
  );
}

/** A category filter over the shop's products. */
function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={onPress}>
      <View className={`h-9 justify-center rounded-full px-4 ${active ? "" : GLASS_LITE}`} style={active ? { backgroundColor: colors.brand } : undefined}>
        <Text maxFontSizeMultiplier={1.2} className={`text-left font-sans-medium text-[14px] ${active ? "text-on-brand" : "text-heading"}`}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Message, Call or WhatsApp: a secondary glass capsule (the shop page has no primary action). */
function ContactButton({ icon, label, a11y, onPress }: { icon: SymbolViewProps["name"]; label: string; a11y: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} className="flex-1">
      {({ pressed }) => (
        <View className={`h-12 flex-row items-center justify-center gap-1.5 rounded-full px-2 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
          <SymbolView name={icon} size={15} weight="semibold" tintColor={colors.mark} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[15px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** An icon, a title and what it says, inside the delivery and returns card. */
function InfoRow({ icon, title, children }: { icon: SymbolViewProps["name"]; title: string; children: React.ReactNode }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row gap-3">
      <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
        <SymbolView name={icon} size={16} weight="semibold" tintColor={colors.mark} />
      </View>
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
          {title}
        </Text>
        <View className="mt-0.5">{children}</View>
      </View>
    </View>
  );
}

/** The page's outline while the shop loads. */
function ShopSkeleton() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  return (
    <SkeletonGroup label={t("simulationFlow.loading")}>
      <Skeleton height={insets.top + 150} radius={0} />
      <View className="gap-3 px-4" style={{ marginTop: -AVATAR / 2 }}>
        <Skeleton height={AVATAR} width={AVATAR} radius={AVATAR / 2} />
        <Skeleton height={28} width="60%" />
        <Skeleton height={16} width="45%" />
        <View className="mt-2 flex-row gap-2.5">
          <Skeleton height={48} radius={24} className="flex-1" />
          <Skeleton height={48} radius={24} className="flex-1" />
        </View>
        <Skeleton height={140} radius={24} className="mt-3" />
        <View className="mt-4">
          <ProductGridSkeleton width={viewport.width - GUTTER * 2} count={2} />
        </View>
      </View>
    </SkeletonGroup>
  );
}
