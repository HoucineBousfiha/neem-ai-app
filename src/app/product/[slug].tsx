import { Image } from "@/components/app-image";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { CartButton } from "@/components/market/cart-button";
import { categoryIcon } from "@/components/market/category-icon";
import { ProductCard } from "@/components/market/product-card";
import { RatingSummary, ReviewItem } from "@/components/market/reviews";
import { Stars } from "@/components/market/stars";
import { TrustStrip } from "@/components/market/trust-strip";
import { BackButton, COLLAPSING_BAR_HEIGHT, CollapsingBar } from "@/components/page/collapsing-bar";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic, successHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { type ProductDetail, type ProductOffer, productHref, shopInitials, useProduct } from "@/lib/marketplace/catalog";
import { addToCart as addOfferToCart, useCardCart } from "@/lib/marketplace/cart";
import { flyToCart } from "@/lib/marketplace/cart-flight";
import { useMarketCity } from "@/lib/marketplace/city";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { noteViewed } from "@/lib/marketplace/recent";
import { productReviewsHref, useProductReviews } from "@/lib/marketplace/reviews";
import { useStartSimulation } from "@/lib/start-simulation";
import { isSkinConcern } from "@/lib/skin-concerns";
import { formatMad, formatRating, isMarketLocale, type MarketLocale, pickLocalized, starsOf } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const GUTTER = 20;

/**
 * A product page (PLAN.md 7.6): photos, brand and name, the sizes with their prices, Simulate for
 * products Neem can simulate, every shop's offer with its price and delivery to the buyer's city,
 * then what the product is (description, benefits, ingredients with their source, concerns, usage
 * only when confirmed) and related products. Back and the heart stay in reach while scrolling, a
 * compact bar with the name fades in past the photos, and Add to cart stays at the bottom with the
 * chosen shop and its delivery fee. Open to guests.
 */
export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const city = useMarketCity();
  const { state, refresh } = useProduct(slug, city);
  const { pull, refreshing, refreshControl } = useNeemRefresh(refresh);

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      {state.status === "ready" ? (
        <ProductView product={state.data} city={city} pull={pull} refreshControl={refreshControl}>
          <PullIndicator pull={pull} refreshing={refreshing} center={insets.top + 30} />
        </ProductView>
      ) : (
        <>
          {state.status === "error" ? (
            <View className="flex-1 justify-center px-6">
              <GlassSurface radius={24} className="items-start gap-2 p-6">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[24px] leading-[30px] text-heading">
                  {state.notFound ? t("market.product.notFoundTitle") : t("market.product.loadFailed")}
                </Text>
                {state.notFound ? (
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
                    {t("market.product.notFoundBody")}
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
            <ProductSkeleton />
          )}
          <View pointerEvents="box-none" className="absolute start-0 end-0 top-0 flex-row px-4" style={{ paddingTop: insets.top + 8 }}>
            <BackButton />
          </View>
        </>
      )}
    </View>
  );
}

/** The cheapest in-stock price of a variant across the offers, or null when no shop has it. */
function bestPrice(offers: ProductOffer[], variantId: string) {
  const prices = offers.flatMap((offer) => offer.variants.filter((variant) => variant.variantId === variantId && variant.inStock).map((variant) => variant.price));
  return prices.length > 0 ? Math.min(...prices) : null;
}

function ProductView({
  product,
  city,
  pull,
  refreshControl,
  children,
}: {
  product: ProductDetail;
  city: string;
  pull: SharedValue<number>;
  refreshControl: ReturnType<typeof useNeemRefresh>["refreshControl"];
  children: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const meta = useMarketplaceMeta();
  const startSimulation = useStartSimulation();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const cityNames = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const cityName = cityNames ? pickLocalized(cityNames, locale) : "";

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    pull.set(Math.max(0, -event.contentOffset.y));
    scrollY.set(event.contentOffset.y);
  });
  // A photo deserves a tall stage; the category icon alone doesn't.
  const galleryHeight = Math.round(viewport.width * (product.images.length > 0 ? 0.86 : 0.64)) + insets.top;
  const offersAt = useRef(0);

  // The size shown first: the first one some shop has in stock.
  const [variantId, setVariantId] = useState(() => product.variants.find((variant) => bestPrice(product.offers, variant.id) !== null)?.id ?? product.variants[0]?.id ?? "");
  const buyable = (offer: ProductOffer) =>
    offer.delivery?.delivers !== false && offer.variants.some((variant) => variant.variantId === variantId && variant.inStock);
  const sellers = product.offers.filter(buyable);
  // The shop Add to cart goes to: the buyer's pick, else the first (cheapest) that can sell this size here.
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = product.offers.find((offer) => offer.shop.slug === picked && buyable(offer)) ?? sellers[0] ?? null;
  const chosenPrice = chosen?.variants.find((variant) => variant.variantId === variantId);
  const discount =
    chosenPrice?.compareAtPrice && chosenPrice.compareAtPrice > chosenPrice.price
      ? Math.round((1 - chosenPrice.price / chosenPrice.compareAtPrice) * 100)
      : 0;
  const favourites = useFavorites();
  const toggleFavourite = useToggleFavorite();
  const favourite = favourites.has(product.slug);
  // Opening a product page puts it first in the recently viewed (Home).
  useEffect(() => {
    noteViewed(product.slug);
  }, [product.slug]);
  // "Added" is a moment, not a state: the button says so, then is ready for another.
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (addedTimer.current) clearTimeout(addedTimer.current);
  }, []);
  const cardCart = useCardCart();
  const addToCart = () => {
    if (!chosenPrice) return;
    successHaptic();
    flyToCart(product.images[0]?.path ?? null);
    addOfferToCart(chosenPrice.offerVariantId);
    setAdded(true);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(false), 1800);
  };

  const chooseSize = (id: string) => {
    if (id === variantId) return;
    selectionHaptic();
    setVariantId(id);
  };
  const chooseShop = (slug: string) => {
    if (slug === chosen?.shop.slug) return;
    selectionHaptic();
    setPicked(slug);
  };
  const reviews = useProductReviews(product.slug);
  const reviewSummary = reviews.state.status === "ready" ? reviews.state.data : null;
  const reviewsAt = useRef(0);
  const toReviews = () => scrollRef.current?.scrollTo({ y: Math.max(0, reviewsAt.current - insets.top - COLLAPSING_BAR_HEIGHT - 24), animated: true });
  const toOffers = () => scrollRef.current?.scrollTo({ y: Math.max(0, offersAt.current - insets.top - COLLAPSING_BAR_HEIGHT - 24), animated: true });

  const description = pickLocalized(product.description, locale);
  const benefits = product.benefits.map((benefit) => pickLocalized(benefit, locale)).filter(Boolean);
  const concerns = product.concerns.filter(isSkinConcern);
  const usage = product.usage ? pickLocalized(product.usage.text, locale) : "";
  const relatedWidth = Math.floor((viewport.width - GUTTER - 12 * 2) / 2.22);
  const sourceLabel = (source: string) =>
    ({ label: t("market.product.sourceLabel"), brand: t("market.product.sourceBrand"), seller: t("market.product.sourceSeller"), admin: t("market.product.sourceAdmin") })[source] ??
    t("market.product.sourceLabel");
  const delivery = chosen?.delivery;
  const barNote = !chosen
    ? ""
    : delivery?.delivers && delivery.free
      ? t("market.product.barDeliveryFree", { shop: chosen.shop.name })
      : delivery?.delivers
        ? t("market.product.barDeliveryFee", { shop: chosen.shop.name, fee: formatMad(delivery.fee, locale) })
        : chosen.shop.name;

  // The details, in reading order; each one after the first gets a hairline above it.
  const details: { key: string; node: React.ReactNode }[] = [];
  if (description)
    details.push({
      key: "about",
      node: (
        <>
          <SectionTitle>{t("market.product.about")}</SectionTitle>
          <ExpandableText lines={4} className="mt-2 text-left font-sans text-[15px] leading-[23px] text-foreground">
            {description}
          </ExpandableText>
        </>
      ),
    });
  if (benefits.length > 0)
    details.push({
      key: "benefits",
      node: (
        <>
          <SectionTitle>{t("market.product.benefits")}</SectionTitle>
          <View className="mt-3 gap-2.5">
            {benefits.map((benefit) => (
              <View key={benefit} className="flex-row gap-3">
                <View className="mt-[3px] h-[18px] w-[18px] items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
                  <SymbolView name={{ ios: "checkmark", android: "check" }} size={10} weight="bold" tintColor={colors.mark} />
                </View>
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[15px] leading-[23px] text-foreground">
                  {benefit}
                </Text>
              </View>
            ))}
          </View>
        </>
      ),
    });
  details.push({
    key: "ingredients",
    node: (
      <>
        <View className="flex-row items-baseline justify-between gap-3">
          <SectionTitle>{t("market.product.ingredients")}</SectionTitle>
          {product.ingredients && product.ingredients.inci.length > 0 ? (
            <SourceBadge>{sourceLabel(product.ingredients.source)}</SourceBadge>
          ) : null}
        </View>
        {product.ingredients && product.ingredients.inci.length > 0 ? (
          // INCI names are Latin in every language: keep them left to right.
          <ExpandableText
            lines={3}
            more={t("market.product.showAll", { count: product.ingredients.inci.length })}
            className="mt-2 font-sans text-[14px] leading-[22px] text-foreground"
            style={{ writingDirection: "ltr", textAlign: "left" }}
          >
            {product.ingredients.inci.join(", ")}
          </ExpandableText>
        ) : (
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[14px] leading-[21px] text-foreground-muted">
            {t("market.product.ingredientsMissing")}
          </Text>
        )}
      </>
    ),
  });
  if (concerns.length > 0)
    details.push({
      key: "concerns",
      node: (
        <>
          <SectionTitle>{t("market.product.concerns")}</SectionTitle>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {concerns.map((concern) => (
              <View key={concern} className={`rounded-full px-3.5 py-1.5 ${GLASS_LITE}`}>
                <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[13px] text-heading">
                  {t(`skinConcerns.${concern}`)}
                </Text>
              </View>
            ))}
          </View>
        </>
      ),
    });
  if (usage && product.usage)
    details.push({
      key: "usage",
      node: (
        <>
          <View className="flex-row items-baseline justify-between gap-3">
            <SectionTitle>{t("market.product.usage")}</SectionTitle>
            <SourceBadge>{sourceLabel(product.usage.source)}</SourceBadge>
          </View>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[15px] leading-[23px] text-foreground">
            {usage}
          </Text>
        </>
      ),
    });

  return (
    <>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingBottom: 132 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {children}
        <Gallery product={product} width={viewport.width} height={galleryHeight} topInset={insets.top} />

        <Animated.View entering={motion.rise(60)} className="px-5 pt-5">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[13px] uppercase tracking-[1.2px] text-mark">
            {product.brand.name}
          </Text>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.15} className="mt-1 text-left font-display text-[28px] leading-[34px] text-heading">
            {product.name}
          </Text>
          {reviewSummary && reviewSummary.ratingAvg !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("market.reviews.summaryLabel", { rating: formatRating(reviewSummary.ratingAvg), count: reviewSummary.count })}
              onPress={toReviews}
              hitSlop={8}
              className="mt-1.5 flex-row items-center gap-1.5 self-start"
            >
              <Stars value={starsOf(reviewSummary.ratingAvg)} size={13} />
              <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[13px] text-heading">
                {formatRating(reviewSummary.ratingAvg)}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="font-sans text-[13px] text-foreground-muted underline">
                {t("market.reviews.count", { count: reviewSummary.count })}
              </Text>
            </Pressable>
          )}
          <View className="mt-2.5 flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
            {chosenPrice ? (
              <>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[24px] text-heading">
                  {formatMad(chosenPrice.price, locale)}
                </Text>
                {chosenPrice.compareAtPrice && discount > 0 ? (
                  <>
                    <Text maxFontSizeMultiplier={1.1} className="font-sans text-[15px] text-foreground-subtle line-through">
                      {formatMad(chosenPrice.compareAtPrice, locale)}
                    </Text>
                    {/* As on the product card. */}
                    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: colors.danger }}>
                      <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[12px] text-white">
                        −{discount}%
                      </Text>
                    </View>
                  </>
                ) : null}
              </>
            ) : (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[15px] text-foreground-muted">
                {t("market.product.unavailable", { city: cityName })}
              </Text>
            )}
          </View>
          {/* Several shops sell it: say the price shown is the best one, and lead to the comparison. */}
          {sellers.length > 1 && chosen === sellers[0] ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={toOffers} className="mt-2 self-start">
              {({ pressed }) => (
                <View className="flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[13px] text-mark">
                    {t("market.product.compareShops", { count: sellers.length })}
                  </Text>
                  <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={10} weight="bold" tintColor={colors.mark} />
                </View>
              )}
            </Pressable>
          ) : null}
        </Animated.View>

        {product.variants.length > 1 && (
          <Animated.View entering={motion.rise(100)} className="mt-6 px-5">
            <SectionLabel>{t("market.product.size")}</SectionLabel>
            <View className="mt-2.5 flex-row flex-wrap gap-2">
              {product.variants.map((variant) => {
                const active = variant.id === variantId;
                const price = bestPrice(product.offers, variant.id);
                return (
                  <Pressable
                    key={variant.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${variant.label}, ${price !== null ? formatMad(price, locale) : t("market.product.outOfStock")}`}
                    onPress={() => chooseSize(variant.id)}
                    className={`min-w-[88px] items-center rounded-[18px] px-4 py-2 ${active ? "" : GLASS_LITE}`}
                    style={[active && { backgroundColor: colors.brand }, price === null && !active && { opacity: 0.55 }]}
                  >
                    <Text maxFontSizeMultiplier={1.2} className={`font-sans-semibold text-[15px] ${active ? "text-on-brand" : "text-heading"}`}>
                      {variant.label}
                    </Text>
                    <Text maxFontSizeMultiplier={1.2} className={`font-sans text-[12px] ${active ? "text-on-brand" : "text-foreground-muted"}`} style={active ? { opacity: 0.85 } : undefined}>
                      {price !== null ? formatMad(price, locale) : t("market.product.outOfStock")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        )}

        {product.simulatable && (
          <Animated.View entering={motion.rise(140)} className="mt-6 px-5">
            <GlassSurface radius={24} className="flex-row items-center gap-3.5 p-4">
              <View
                className="h-[48px] w-[48px] items-center justify-center rounded-full"
                style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
              >
                <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={20} tintColor={colors.onBrand} />
              </View>
              <View className="flex-1 gap-0.5">
                <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[18px] leading-[23px] text-heading">
                  {t("market.product.simulateTitle")}
                </Text>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                  {t("market.product.simulateBody")}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => startSimulation(product.slug)} className={`rounded-full px-4 py-2.5 ${GLASS_LITE}`}>
                <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-heading">
                  {t("market.product.simulateCta")}
                </Text>
              </Pressable>
            </GlassSurface>
          </Animated.View>
        )}

        {product.offers.length > 0 && (
          <View
            className="mt-8 px-5"
            onLayout={(event) => {
              offersAt.current = event.nativeEvent.layout.y;
            }}
          >
            <SectionTitle>{product.offers.length === 1 ? t("market.product.soldByOne") : t("market.product.soldByMany", { count: product.offers.length })}</SectionTitle>
            <View accessibilityRole="radiogroup" className="mt-3 gap-2.5">
              {product.offers.map((offer, index) => (
                <OfferRow
                  key={offer.shop.slug}
                  offer={offer}
                  variantId={variantId}
                  cityName={cityName}
                  locale={locale}
                  best={index === 0 && buyable(offer) && sellers.length > 1}
                  selected={chosen?.shop.slug === offer.shop.slug}
                  onSelect={buyable(offer) ? () => chooseShop(offer.shop.slug) : undefined}
                />
              ))}
            </View>
            <View className="mt-4">
              <TrustStrip />
            </View>
          </View>
        )}

        <View className="mt-9 px-5">
          {details.map((detail, index) => (
            <View key={detail.key}>
              {index > 0 && <View className="my-6" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />}
              {detail.node}
            </View>
          ))}
        </View>

        {reviewSummary && (
          <View
            className="mt-10 px-5"
            onLayout={(event) => {
              reviewsAt.current = event.nativeEvent.layout.y;
            }}
          >
            <SectionTitle>{t("market.reviews.sectionTitle")}</SectionTitle>
            {reviewSummary.count === 0 ? (
              <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
                {t("market.reviews.none")}
              </Text>
            ) : (
              <GlassSurface radius={24} className="mt-3 p-4">
                <RatingSummary reviews={reviewSummary} />
                <View className="my-4" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
                {reviewSummary.reviews.slice(0, 3).map((review, index) => (
                  <ReviewItem key={review.id} review={review} divider={index > 0} />
                ))}
                {reviewSummary.count > 3 && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(productReviewsHref(product.slug))}
                    className={`mt-4 h-11 flex-row items-center justify-center gap-1.5 rounded-full ${GLASS_LITE}`}
                  >
                    {({ pressed }) => (
                      <View className="flex-row items-center gap-1.5" style={{ opacity: pressed ? 0.6 : 1 }}>
                        <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[14px] text-heading">
                          {t("market.reviews.seeAll")}
                        </Text>
                        <SymbolView
                          name={{ ios: "chevron.forward", android: "chevron_right" }}
                          size={11}
                          weight="semibold"
                          tintColor={colors.foregroundMuted}
                          style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
                        />
                      </View>
                    )}
                  </Pressable>
                )}
              </GlassSurface>
            )}
          </View>
        )}

        {product.related.length > 0 && (
          <View className="mt-10">
            <View className="px-5">
              <SectionTitle>{t("market.product.related")}</SectionTitle>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              directionalLockEnabled
              alwaysBounceVertical={false}
              decelerationRate="fast"
              snapToInterval={relatedWidth + 12}
              disableIntervalMomentum
              contentContainerClassName="gap-3 px-5 pb-2 pt-3"
            >
              {product.related.map((card) => (
                <ProductCard
                  key={card.slug}
                  product={card}
                  width={relatedWidth}
                  favourite={favourites.has(card.slug)}
                  added={cardCart.inCart(card.offerVariantId)}
                  onOpen={() => router.push(productHref(card.slug))}
                  onFavourite={() => toggleFavourite(card.slug)}
                  onSimulate={startSimulation}
                  onAdd={() => cardCart.add(card.offerVariantId, card.imagePath)}
                />
              ))}
            </ScrollView>
          </View>
        )}
      </Animated.ScrollView>

      <CollapsingBar
        scrollY={scrollY}
        reveal={galleryHeight - insets.top - COLLAPSING_BAR_HEIGHT}
        title={product.name}
        end={
          <View className="flex-row gap-2.5">
            <GlassIconButton
              icon={favourite ? { ios: "heart.fill", android: "favorite" } : { ios: "heart", android: "favorite_border" }}
              label={favourite ? t("market.product.unfavourite") : t("market.product.favourite")}
              selected={favourite}
              size={44}
              onPress={() => toggleFavourite(product.slug)}
            />
            <CartButton />
          </View>
        }
      />

      {/* Add to cart, always in reach: the price at the chosen shop and its delivery, then the forest button. */}
      <View className="absolute bottom-0 start-0 end-0">
        <GlassSurface radius={0} className="flex-row items-center gap-4 px-5 pt-3" style={{ paddingBottom: insets.bottom + 10 }}>
          {/* A calm wash, so the backdrop's leaves don't smudge behind the price. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `${colors.canvas}B3` }]} />
          <View pointerEvents="none" className="absolute start-0 end-0 top-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
          <View className="flex-1">
            {chosen && chosenPrice ? (
              <>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] text-heading">
                  {formatMad(chosenPrice.price, locale)}
                </Text>
                <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
                  {barNote}
                </Text>
              </>
            ) : (
              <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                {t("market.product.unavailable", { city: cityName })}
              </Text>
            )}
          </View>
          <View className="flex-[1.2]">
            <PrimaryButton
              label={added ? t("market.product.added") : t("market.product.addToCart")}
              icon={added ? { ios: "checkmark", android: "check" } : { ios: "cart.badge.plus", android: "add_shopping_cart" }}
              disabled={!chosenPrice}
              onPress={addToCart}
            />
          </View>
        </GlassSurface>
      </View>
    </>
  );
}

/** The photos, swiped sideways (or the category icon on the studio backdrop), with the AI Simulate badge. */
function Gallery({ product, width, height, topInset }: { product: ProductDetail; width: number; height: number; topInset: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [page, setPage] = useState(0);
  const images = product.images;
  return (
    <View
      style={{
        height,
        experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 50%, ${colors.stage} 0%, ${colors.stageDeep} 100%)`,
      }}
      className="overflow-hidden rounded-b-[32px]"
    >
      {images.length > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) => setPage(Math.round(Math.abs(event.nativeEvent.contentOffset.x) / width))}
        >
          {images.map((image, index) => (
            <Image
              key={image.path}
              source={{ uri: imageKitUrl(image.path, { width }) }}
              style={{ width, height }}
              contentFit="contain"
              accessibilityLabel={t("market.product.gallery", { index: index + 1, count: images.length })}
            />
          ))}
        </ScrollView>
      ) : (
        <View className="flex-1 items-center justify-center" style={{ paddingTop: topInset }}>
          <View className="absolute h-[22px] w-[36%] rounded-[50%]" style={{ bottom: "15%", backgroundColor: colors.stageDeep }} />
          <SymbolView name={categoryIcon(product.category.icon)} size={width * 0.22} weight="ultraLight" tintColor={colors.mark} style={{ marginBottom: 12 }} />
        </View>
      )}
      {images.length > 1 && (
        <View pointerEvents="none" className="absolute bottom-4 start-0 end-0 flex-row justify-center gap-1.5">
          {images.map((image, index) => (
            <View key={image.path} className="h-1.5 rounded-full" style={{ width: index === page ? 16 : 6, backgroundColor: index === page ? colors.heading : colors.foregroundSubtle }} />
          ))}
        </View>
      )}
      {product.simulatable ? (
        <View className="absolute bottom-4 start-5 flex-row items-center gap-1 rounded-full px-2.5 py-1.5" style={{ backgroundColor: colors.marketBadge }}>
          <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={12} weight="semibold" tintColor={colors.heading} />
          <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[12px] text-heading">
            {t("market.card.aiSimulate")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Long text cut to a few lines, with Read more when it runs longer. */
function ExpandableText({
  children,
  lines,
  more,
  className,
  style,
}: {
  children: string;
  lines: number;
  /** The label that opens it; Read more by default. */
  more?: string;
  className: string;
  style?: React.ComponentProps<typeof Text>["style"];
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  return (
    <View>
      {/* Measured unclipped and unseen, to know whether it runs past `lines`. */}
      <Text
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        maxFontSizeMultiplier={1.3}
        className={`${className} absolute start-0 end-0 opacity-0`}
        style={style}
        onTextLayout={(event) => setLong(event.nativeEvent.lines.length > lines)}
      >
        {children}
      </Text>
      <Text numberOfLines={open ? undefined : lines} maxFontSizeMultiplier={1.3} className={className} style={style}>
        {children}
      </Text>
      {long && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen((on) => !on)} className="mt-1.5 self-start">
          {({ pressed }) => (
            <View className="flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
              <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-mark">
                {open ? t("market.product.showLess") : (more ?? t("market.product.readMore"))}
              </Text>
              <SymbolView name={{ ios: open ? "chevron.up" : "chevron.down", android: open ? "expand_less" : "expand_more" }} size={10} weight="bold" tintColor={colors.mark} />
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

/** Where a piece of information comes from (the label, the brand, the shop, Neem). */
function SourceBadge({ children }: { children: string }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center gap-1 rounded-full px-2 py-0.5" style={{ backgroundColor: colors.marketBadge }}>
      <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={10} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.1} className="font-sans-medium text-[11px] text-mark">
        {children}
      </Text>
    </View>
  );
}

/** One shop's offer: who sells it, the price of the chosen size, delivery to the city. Tap to choose it. */
function OfferRow({
  offer,
  variantId,
  cityName,
  locale,
  best,
  selected,
  onSelect,
}: {
  offer: ProductOffer;
  variantId: string;
  cityName: string;
  locale: MarketLocale;
  best: boolean;
  selected: boolean;
  onSelect?: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const variant = offer.variants.find((entry) => entry.variantId === variantId);
  const delivery = offer.delivery;
  const eta = delivery?.delivers && delivery.etaDays ? (delivery.etaDays <= 1 ? t("market.product.etaOne") : t("market.product.etaMany", { count: delivery.etaDays })) : null;
  const deliveryText = !delivery
    ? null
    : !delivery.delivers
      ? t("market.product.noDelivery", { city: cityName })
      : delivery.free
        ? t("market.product.deliveryFree", { city: cityName })
        : t("market.product.deliveryFee", { city: cityName, fee: formatMad(delivery.fee, locale) });
  const rating = offer.shop.ratingAvg !== null ? (offer.shop.ratingAvg / 100).toFixed(1) : null;

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !onSelect }}
      accessibilityLabel={onSelect ? t("market.product.chooseShop", { shop: offer.shop.name }) : offer.shop.name}
      disabled={!onSelect}
      onPress={onSelect}
    >
      {({ pressed }) => (
        <View
          className={`flex-row items-center gap-3 rounded-[20px] p-3.5 ${GLASS_LITE}`}
          style={[
            { opacity: onSelect ? (pressed ? 0.85 : 1) : 0.55 },
            selected && { borderColor: colors.brand, borderWidth: 1.5, backgroundColor: colors.marketBadge },
          ]}
        >
          <View>
            <View
              className="h-[42px] w-[42px] items-center justify-center rounded-full"
              style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
            >
              <Text maxFontSizeMultiplier={1} className="font-display text-[14px] text-on-brand">
                {shopInitials(offer.shop.name)}
              </Text>
            </View>
            {selected ? (
              <View
                className="absolute -bottom-0.5 -end-0.5 h-[18px] w-[18px] items-center justify-center rounded-full"
                style={{ backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.canvas }}
              >
                <SymbolView name={{ ios: "checkmark", android: "check" }} size={8} weight="black" tintColor={colors.onBrand} />
              </View>
            ) : null}
          </View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-1">
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[15px] text-heading">
                {offer.shop.name}
              </Text>
              {offer.shop.verified ? (
                <View accessible accessibilityLabel={t("market.shop.verified")}>
                  <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={13} tintColor={colors.brand} />
                </View>
              ) : null}
              {rating ? (
                <View className="ms-1 flex-row items-center gap-0.5">
                  <SymbolView name={{ ios: "star.fill", android: "star" }} size={10} tintColor={colors.plusHoney} />
                  <Text maxFontSizeMultiplier={1.2} className="font-sans text-[12px] text-foreground-muted">
                    {rating}
                  </Text>
                </View>
              ) : null}
            </View>
            {deliveryText ? (
              <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
                {deliveryText}
                {eta ? ` · ${eta}` : ""}
              </Text>
            ) : null}
          </View>
          <View className="items-end gap-0.5">
            {variant ? (
              variant.inStock ? (
                <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-heading">
                  {formatMad(variant.price, locale)}
                </Text>
              ) : (
                <Text maxFontSizeMultiplier={1.2} className="font-sans text-[12px] text-foreground-muted">
                  {t("market.product.outOfStock")}
                </Text>
              )
            ) : (
              <Text maxFontSizeMultiplier={1.2} className="font-sans text-[12px] text-foreground-muted">
                {t("market.product.notThisSize")}
              </Text>
            )}
            {best ? (
              <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[11px] text-mark">
                {t("market.product.bestPrice")}
              </Text>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[21px] leading-[27px] text-heading">
      {children}
    </Text>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[12px] uppercase tracking-[1px] text-foreground-muted">
      {children}
    </Text>
  );
}

/** The page's outline while the product loads. */
function ProductSkeleton() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  return (
    <SkeletonGroup label={t("simulationFlow.loading")}>
      <Skeleton height={Math.round(viewport.width * 0.86) + insets.top} radius={32} />
      <View className="gap-3 px-5 pt-5">
        <Skeleton height={12} width="30%" />
        <Skeleton height={28} width="85%" />
        <Skeleton height={22} width="35%" />
        <View className="mt-4 flex-row gap-2">
          <Skeleton height={36} width={80} radius={18} />
          <Skeleton height={36} width={80} radius={18} />
        </View>
        <Skeleton height={80} radius={24} className="mt-4" />
        <Skeleton height={70} radius={20} className="mt-2" />
        <Skeleton height={70} radius={20} />
      </View>
    </SkeletonGroup>
  );
}
