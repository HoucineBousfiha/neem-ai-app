import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Image } from "@/components/app-image";
import { CartButton } from "@/components/market/cart-button";
import { categoryIcon } from "@/components/market/category-icon";
import { CartStepperButton } from "@/components/market/cart-stepper-button";
import { PhotoGallery } from "@/components/market/photo-gallery";
import { ProductGrid } from "@/components/market/product-card";
import { RatingSummary, ReviewItem } from "@/components/market/reviews";
import { ReportFlag } from "@/components/market/report-flag";
import { SECTION_TABS_HEIGHT, SectionTabs } from "@/components/market/section-tabs";
import { SizeChips } from "@/components/market/size-chips";
import { Stars } from "@/components/market/stars";
import { SearchButton } from "@/components/market/search-field";
import { TrustStrip } from "@/components/market/trust-strip";
import { BackButton, COLLAPSING_BAR_HEIGHT, CollapsingBar } from "@/components/page/collapsing-bar";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic, successHaptic } from "@/lib/haptics";
import { type ListingCard, openedCard, type ProductDetail, type ProductOffer, shopHref, shopInitials, useProduct } from "@/lib/marketplace/catalog";
import { addToCart as addOfferToCart } from "@/lib/marketplace/cart";
import { awaySeller, canSell, citiesSelling, firstSize, sellersOf } from "@/lib/marketplace/offer-choice";
import { flyToCart } from "@/lib/marketplace/cart-flight";
import { useShownCities } from "@/lib/marketplace/city";
import { openDeliveryCity, useCityNames, useDeliverTo } from "@/lib/marketplace/city-names";
import { useMessageShop } from "@/lib/marketplace/message-shop";
import { openExplore } from "@/lib/marketplace/explore";
import { promoDay } from "@/lib/marketplace/promotions";
import { useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { noteProductViewed } from "@/lib/marketplace/history";
import { productReviewsHref, useProductReviews } from "@/lib/marketplace/reviews";
import { useStartSimulation } from "@/lib/start-simulation";
import { isSkinConcern } from "@/lib/skin-concerns";
import { formatMad, formatRating, isMarketLocale, type MarketLocale, pickLocalized, starsOf } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const GUTTER = 16;
/** Shops shown before "Show all". */
const FIRST_SHOPS = 3;

/** The page's blocks, in reading order: each has a tab in the bar. */
const SECTIONS = ["overview", "shops", "details", "reviews", "similar"] as const;
type Section = (typeof SECTIONS)[number];

/**
 * A product page (PLAN.md 7.6, 7.9), in clear blocks: photos (a tap opens them full screen); price,
 * name, rating and sizes; delivery to the buyer's city (or, not delivered there, the cities it goes to
 * and a way to have it sent to one) and Simulate; the shops to compare; what the
 * product is; its reviews; similar products. Past the photos, the bar at the top shows the blocks as
 * tabs: the one being read is underlined, a tap goes to another. Back, search, the heart and the cart
 * stay in the bar, and Add to cart stays at the bottom with the chosen shop and its delivery fee.
 * Open to guests.
 */
export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { state, refresh } = useProduct(slug, useShownCities());
  const { pull, refreshing, refreshControl } = useNeemRefresh(refresh);
  // Opened from a card: what it showed is here on the first frame, and stays in place as the rest comes.
  const [card] = useState(() => openedCard(slug));
  const [known] = useState(state.status === "ready");

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      {state.status === "ready" ? (
        <ProductView product={state.data} first={card?.photo} still={card !== null || known} pull={pull} refreshControl={refreshControl}>
          <PullIndicator pull={pull} refreshing={refreshing} center={insets.top + COLLAPSING_BAR_HEIGHT + 40} over />
        </ProductView>
      ) : (
        <>
          {state.status === "error" ? (
            <View className="flex-1 justify-center px-6">
              <GlassSurface radius={16} className="items-start gap-2 p-6">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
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
            <ProductSkeleton card={card?.card} photo={card?.photo} />
          )}
          <View pointerEvents="box-none" className="absolute start-0 end-0 top-0 flex-row px-4" style={{ paddingTop: insets.top + 8 }}>
            <BackButton />
          </View>
        </>
      )}
    </View>
  );
}

function ProductView({
  product,
  first,
  still,
  pull,
  refreshControl,
  children,
}: {
  product: ProductDetail;
  first?: string | null;
  /** Its start was on screen already: nothing rises in again. */
  still: boolean;
  pull: SharedValue<number>;
  refreshControl: ReturnType<typeof useNeemRefresh>["refreshControl"];
  children: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const startSimulation = useStartSimulation();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const names = useCityNames();
  const cityName = names.delivery;

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  // A photo deserves a tall stage; the category icon alone doesn't.
  const galleryHeight = Math.round(viewport.width * (product.images.length > 0 ? 1 : 0.6)) + insets.top;
  // The bar with the section tabs covers this much; a block chosen there stops right under it.
  const barHeight = insets.top + COLLAPSING_BAR_HEIGHT + 8 + SECTION_TABS_HEIGHT;
  const reveal = galleryHeight - insets.top - COLLAPSING_BAR_HEIGHT;

  // Where each block starts, and the one being read (it follows the scroll).
  const [starts] = useState(() => new Map<Section, number>());
  const sectionStarts = useSharedValue<{ key: Section; y: number }[]>([]);
  const measured = (key: Section) => (event: LayoutChangeEvent) => {
    starts.set(key, event.nativeEvent.layout.y);
    sectionStarts.set(SECTIONS.filter((entry) => starts.has(entry)).map((entry) => ({ key: entry, y: starts.get(entry) ?? 0 })));
  };
  const [section, setSection] = useState<Section>("overview");
  const [barShown, setBarShown] = useState(false);
  const reading = useSharedValue<Section>("overview");
  const shown = useSharedValue(false);
  // While a tapped tab scrolls the page, the tabs passed on the way don't light up.
  const jumping = useSharedValue(false);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      pull.set(Math.max(0, -y));
      scrollY.set(y);
      const past = y >= reveal - 30;
      if (past !== shown.get()) {
        shown.set(past);
        scheduleOnRN(setBarShown, past);
      }
      if (jumping.get()) return;
      const list = sectionStarts.get();
      let now: Section = "overview";
      for (const entry of list) if (entry.y <= y + barHeight + 40) now = entry.key;
      // The last block may be too short to reach the bar.
      if (list.length > 0 && y > 0 && y + event.layoutMeasurement.height >= event.contentSize.height - 4) now = list[list.length - 1].key;
      if (now !== reading.get()) {
        reading.set(now);
        scheduleOnRN(setSection, now);
      }
    },
    onBeginDrag: () => {
      jumping.set(false);
    },
    onMomentumEnd: () => {
      jumping.set(false);
    },
  });
  const goTo = (key: Section) => {
    jumping.set(true);
    reading.set(key);
    setSection(key);
    scrollRef.current?.scrollTo({ y: key === "overview" ? 0 : Math.max(0, (starts.get(key) ?? 0) - barHeight), animated: true });
  };

  // The size shown first: the first one some shop has in stock.
  const [variantId, setVariantId] = useState(() => firstSize(product) ?? "");
  const buyable = (offer: ProductOffer) => canSell(offer, variantId);
  const sellers = sellersOf(product, variantId);
  // The shop Add to cart goes to: the buyer's pick, else the first (cheapest) that can sell this size here.
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = product.offers.find((offer) => offer.shop.slug === picked && buyable(offer)) ?? sellers[0] ?? null;
  // Nobody delivers it here: its price still shows, with the cities it goes to.
  const away = chosen ? null : awaySeller(product, variantId);
  // The shop the page speaks of: its price, its page, a message to it.
  const seller = chosen ?? away;
  const messageShop = useMessageShop(seller?.shop);
  const awayCities = away ? citiesSelling(product, variantId) : [];
  const deliverTo = useDeliverTo();
  const deliverThere = () => (awayCities.length === 1 ? deliverTo(awayCities[0]) : openDeliveryCity(awayCities.length > 0 ? awayCities : undefined));
  const chosenPrice = seller?.variants.find((variant) => variant.variantId === variantId);
  const discount =
    chosenPrice?.compareAtPrice && chosenPrice.compareAtPrice > chosenPrice.price
      ? Math.round((1 - chosenPrice.price / chosenPrice.compareAtPrice) * 100)
      : 0;
  const favourites = useFavorites();
  const toggleFavourite = useToggleFavorite();
  const favourite = favourites.has(product.slug);
  // Opening a product page puts it first in the browsing history.
  useEffect(() => {
    noteProductViewed(product.slug);
  }, [product.slug]);
  const addToCart = () => {
    if (!chosen || !chosenPrice) return;
    successHaptic();
    flyToCart(product.images[0]?.path ?? null, { quiet: true });
    addOfferToCart(chosenPrice.offerVariantId);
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
  const reviewsFailed = reviews.state.status === "error";
  const [allShops, setAllShops] = useState(false);
  const listedOffers = allShops ? product.offers : product.offers.filter((offer, index) => index < FIRST_SHOPS || offer === chosen);
  const tabs = SECTIONS.filter(
    (key) => (key !== "shops" || product.offers.length > 0) && (key !== "reviews" || !reviewsFailed) && (key !== "similar" || product.related.length > 0),
  ).map((key) => ({ key, label: t(`market.product.tabs.${key}`) }));

  const description = pickLocalized(product.description, locale);
  const benefits = product.benefits.map((benefit) => pickLocalized(benefit, locale)).filter(Boolean);
  const concerns = product.concerns.filter(isSkinConcern);
  const usage = product.usage ? pickLocalized(product.usage.text, locale) : "";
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

  const eta = delivery?.delivers && delivery.etaDays ? (delivery.etaDays <= 1 ? t("market.shopPage.etaOneShort") : t("market.shopPage.etaManyShort", { count: delivery.etaDays })) : null;
  const deliveryLine = away
    ? t("market.product.notHere", { city: cityName })
    : !delivery?.delivers
      ? t("market.product.outOfStock")
      : delivery.free
        ? t("market.product.deliveryFree", { city: cityName })
        : t("market.product.deliveryFee", { city: cityName, fee: formatMad(delivery.fee, locale) });
  const facts = [
    { label: t("market.product.factBrand"), value: product.brand.name },
    { label: t("market.product.factCategory"), value: pickLocalized(product.category.names, locale) },
    ...(product.variants.length > 0 ? [{ label: t("market.product.factSizes"), value: product.variants.map((variant) => variant.label).join(" · ") }] : []),
  ];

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
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-heading">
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
        <PhotoGallery product={product} width={viewport.width} height={galleryHeight} topInset={insets.top} pull={pull} first={first} />

        <Animated.View entering={still ? undefined : motion.rise(60)}>
          <Block first onLayout={measured("overview")}>
          <View className="flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
            {chosenPrice ? (
              <>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[24px] text-heading">
                  {formatMad(chosenPrice.price, locale)}
                </Text>
                {chosenPrice.compareAtPrice && discount > 0 ? (
                  <>
                    <Text maxFontSizeMultiplier={1.1} className="text-left font-sans text-[15px] text-foreground-subtle line-through">
                      {formatMad(chosenPrice.compareAtPrice, locale)}
                    </Text>
                    {/* As on the product card. */}
                    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: colors.danger }}>
                      <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[12px] text-white">
                        −{discount}%
                      </Text>
                    </View>
                  </>
                ) : null}
              </>
            ) : (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[15px] text-foreground-muted">
                {t("market.product.outOfStock")}
              </Text>
            )}
          </View>
          {chosenPrice?.promoUntil ? (
            <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans-medium text-[13px] text-foreground-muted">
              {t("market.product.priceUntil", { day: promoDay(chosenPrice.promoUntil, locale) })}
            </Text>
          ) : null}
          {/* Several shops sell it: say the price shown is the best one, and lead to the comparison. */}
          {sellers.length > 1 && chosen === sellers[0] ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => goTo("shops")} className="mt-1.5 self-start">
              {({ pressed }) => (
                <View className="flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-mark">
                    {t("market.product.compareShops", { count: sellers.length })}
                  </Text>
                  <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={10} weight="bold" tintColor={colors.mark} />
                </View>
              )}
            </Pressable>
          ) : null}
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.15} className="mt-3 text-left font-sans-semibold text-[20px] leading-[27px] text-heading">
            {product.name}
          </Text>
          <View className="mt-1.5 flex-row flex-wrap items-center gap-x-4 gap-y-1.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("market.product.allFromBrand", { brand: product.brand.name })}
              hitSlop={8}
              onPress={() => openExplore({ brand: product.brand.slug })}
              className="flex-row items-center gap-1 active:opacity-60"
            >
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-mark">
                {product.brand.name}
              </Text>
              <Chevron color={colors.mark} />
            </Pressable>
          {reviewSummary && reviewSummary.ratingAvg !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("market.reviews.summaryLabel", { rating: formatRating(reviewSummary.ratingAvg), count: reviewSummary.count })}
              onPress={() => goTo("reviews")}
              hitSlop={8}
              className="flex-row items-center gap-1.5"
            >
              <Stars value={starsOf(reviewSummary.ratingAvg)} size={13} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[13px] text-heading">
                {formatRating(reviewSummary.ratingAvg)}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted underline">
                {t("market.reviews.count", { count: reviewSummary.count })}
              </Text>
            </Pressable>
          )}
            <ReportFlag target={{ kind: "product", subject: product.slug, label: product.name }} className="ms-auto" />
          </View>
          {product.variants.length > 1 && (
            <View className="mt-5">
              <SizeChips product={product} selected={variantId} locale={locale} onSelect={chooseSize} />
            </View>
          )}
          </Block>

          <Block>
            <InfoRow
              icon={{ ios: "shippingbox", android: "local_shipping" }}
              title={deliveryLine}
              note={away ? names.deliversTo(awayCities) : delivery?.delivers ? eta : null}
              action={awayCities.length === 1 ? t("market.product.deliverThere", { city: names.cityName(awayCities[0]) }) : t("market.product.changeCity")}
              onPress={deliverThere}
            />
            <Divider className="my-4" />
            <TrustStrip />
          </Block>

          {product.simulatable && (
            <Block>
              <InfoRow
                icon={{ ios: "sparkles", android: "auto_awesome" }}
                title={t("market.product.simulateTitle")}
                note={t("market.product.simulateBody")}
                action={t("market.product.simulateCta")}
                onPress={() => startSimulation(product.slug)}
              />
            </Block>
          )}
        </Animated.View>

        {product.offers.length > 0 && (
          <Block onLayout={measured("shops")}>
            <SectionTitle>{product.offers.length === 1 ? t("market.product.soldByOne") : t("market.product.soldByMany", { count: product.offers.length })}</SectionTitle>
            <View accessibilityRole="radiogroup" className="mt-3 gap-2.5">
              {listedOffers.map((offer) => (
                <OfferRow
                  key={offer.shop.slug}
                  offer={offer}
                  variantId={variantId}
                  cityName={cityName}
                  deliversTo={names.deliversTo(offer.cities)}
                  locale={locale}
                  best={offer === sellers[0] && sellers.length > 1}
                  selected={chosen?.shop.slug === offer.shop.slug}
                  onSelect={buyable(offer) ? () => chooseShop(offer.shop.slug) : undefined}
                />
              ))}
            </View>
            {listedOffers.length < product.offers.length && (
              <Pressable accessibilityRole="button" onPress={() => setAllShops(true)} className={`mt-3 h-11 items-center justify-center rounded-full active:opacity-60 ${GLASS_LITE}`}>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
                  {t("market.product.allShops", { count: product.offers.length })}
                </Text>
              </Pressable>
            )}
            {seller && (
              <View className="mt-3 flex-row gap-2.5">
                {messageShop && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("market.chat.messageShop", { shop: seller.shop.name })}
                    onPress={() => messageShop({ kind: "product", slug: product.slug, name: `${product.brand.name} ${product.name}`, imagePath: product.images[0]?.path ?? null, icon: product.category.icon })}
                    className={`h-11 flex-1 flex-row items-center justify-center gap-2 rounded-full px-3 active:opacity-60 ${GLASS_LITE}`}
                  >
                    <SymbolView name={{ ios: "bubble.left.fill", android: "chat_bubble" }} size={14} tintColor={colors.mark} />
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-medium text-[14px] text-heading">
                      {t("market.chat.askShop")}
                    </Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" onPress={() => router.push(shopHref(seller.shop.slug))} className={`h-11 flex-1 flex-row items-center justify-center gap-1 rounded-full px-3 active:opacity-60 ${GLASS_LITE}`}>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-medium text-[14px] text-heading">
                    {t("market.product.visitShop", { shop: seller.shop.name })}
                  </Text>
                  <Chevron color={colors.mark} />
                </Pressable>
              </View>
            )}
          </Block>
        )}

        <Block onLayout={measured("details")}>
          <SectionTitle>{t("market.product.details")}</SectionTitle>
          <View className="mb-6 mt-3 rounded-[12px] bg-surface-muted px-3.5">
            {facts.map((fact, index) => (
              <View key={fact.label}>
                {index > 0 && <Divider />}
                <View accessible className="flex-row gap-3 py-2.5">
                  <Text maxFontSizeMultiplier={1.2} className="w-[38%] text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
                    {fact.label}
                  </Text>
                  <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-medium text-[14px] leading-[20px] text-heading">
                    {fact.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          {details.map((detail, index) => (
            <View key={detail.key}>
              {index > 0 && <Divider className="my-6" />}
              {detail.node}
            </View>
          ))}
        </Block>

        {!reviewsFailed && (
          <Block onLayout={measured("reviews")}>
            <SectionTitle>{t("market.reviews.sectionTitle")}</SectionTitle>
            {!reviewSummary ? (
              <SkeletonGroup label={t("simulationFlow.loading")}>
                <Skeleton height={18} width="60%" className="mt-3" />
              </SkeletonGroup>
            ) : reviewSummary.count === 0 ? (
              <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
                {t("market.reviews.none")}
              </Text>
            ) : (
              <View className="mt-4">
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
                        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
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
              </View>
            )}
          </Block>
        )}

        {product.related.length > 0 && (
          <View className="mt-6" onLayout={measured("similar")}>
            <View className="px-4 pt-2">
              <SectionTitle>{t("market.product.related")}</SectionTitle>
            </View>
            <View className="mt-3 px-4">
              <ProductGrid products={product.related} width={viewport.width - GUTTER * 2} />
            </View>
          </View>
        )}
      </Animated.ScrollView>
      {/* The refresh badge, over the photo that stretches with the pull. */}
      {children}

      <CollapsingBar
        scrollY={scrollY}
        reveal={reveal}
        title={product.name}
        below={{ height: SECTION_TABS_HEIGHT, shown: barShown, node: <SectionTabs tabs={tabs} value={section} onSelect={goTo} /> }}
        end={
          <View className="flex-row gap-2">
            <SearchButton />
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
        <View className="flex-row items-center gap-4 bg-canvas px-4 pt-3" style={{ paddingBottom: insets.bottom + 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          <View className="flex-1">
            {chosenPrice ? (
              <>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] text-heading">
                  {formatMad(chosenPrice.price, locale)}
                </Text>
                <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
                  {away ? deliveryLine : barNote}
                </Text>
              </>
            ) : (
              <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                {t("market.product.outOfStock")}
              </Text>
            )}
          </View>
          <View className="flex-[1.2]">
            {away && awayCities.length > 0 ? (
              <PrimaryButton label={awayCities.length === 1 ? t("market.product.deliverThere", { city: names.cityName(awayCities[0]) }) : t("market.product.chooseThere")} onPress={deliverThere} />
            ) : (
              <CartStepperButton offerVariantId={chosen ? chosenPrice?.offerVariantId : undefined} label={t("market.product.addToCart")} onAdd={addToCart} />
            )}
          </View>
        </View>
      </View>
    </>
  );
}

/** One block of the page: a full-width white panel, set apart from the next by the canvas. */
function Block({ children, first = false, onLayout }: { children: React.ReactNode; first?: boolean; onLayout?: (event: LayoutChangeEvent) => void }) {
  const colors = useThemeColors();
  return (
    <View onLayout={onLayout} className={`px-4 py-5 ${first ? "" : "mt-2.5"}`} style={{ backgroundColor: colors.marketCard }}>
      {children}
    </View>
  );
}

function Divider({ className = "" }: { className?: string }) {
  const colors = useThemeColors();
  return <View className={className} style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />;
}

/** A small arrow towards the end of the line (it turns round in Arabic). */
function Chevron({ color }: { color: string }) {
  return (
    <SymbolView
      name={{ ios: "chevron.right", android: "chevron_right" }}
      size={10}
      weight="bold"
      tintColor={color}
      style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
    />
  );
}

/** One line of help with what it leads to: delivery (change the city), Simulate. The whole row is the button. */
function InfoRow({ icon, title, note, action, onPress }: { icon: SymbolViewProps["name"]; title: string; note: string | null; action: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, note, action].filter(Boolean).join(", ")} onPress={onPress} className="flex-row items-center gap-3 active:opacity-60">
      <SymbolView name={icon} size={22} tintColor={colors.mark} />
      <View className="flex-1 gap-0.5">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
          {title}
        </Text>
        {note ? (
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
            {note}
          </Text>
        ) : null}
      </View>
      <View className="flex-row items-center gap-1">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-mark">
          {action}
        </Text>
        <Chevron color={colors.mark} />
      </View>
    </Pressable>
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
        className={`text-left ${className} absolute start-0 end-0 opacity-0`}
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
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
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
      <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-medium text-[11px] text-mark">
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
  deliversTo,
  locale,
  best,
  selected,
  onSelect,
}: {
  offer: ProductOffer;
  variantId: string;
  cityName: string;
  /** Where the shop delivers, said when that leaves out the buyer's city. */
  deliversTo: string;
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
      ? `${t("market.product.noDelivery", { city: cityName })} · ${deliversTo}`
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
          className={`flex-row items-center gap-3 rounded-[14px] p-3.5 ${GLASS_LITE}`}
          style={[
            { opacity: onSelect ? (pressed ? 0.85 : 1) : 0.55 },
            selected && { borderColor: colors.brand, borderWidth: 1.5, backgroundColor: colors.marketBadge },
          ]}
        >
          <View>
            <View
              className="h-[42px] w-[42px] items-center justify-center rounded-full"
              style={{ backgroundColor: colors.brand }}
            >
              <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[14px] text-on-brand">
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
                  <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={13} tintColor={colors.mark} />
                </View>
              ) : null}
              {rating ? (
                <View className="ms-1 flex-row items-center gap-0.5">
                  <SymbolView name={{ ios: "star.fill", android: "star" }} size={10} tintColor={colors.plusHoney} />
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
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
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                  {formatMad(variant.price, locale)}
                </Text>
              ) : (
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                  {t("market.product.outOfStock")}
                </Text>
              )
            ) : (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                {t("market.product.notThisSize")}
              </Text>
            )}
            {best ? (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[11px] text-mark">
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
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] leading-[23px] text-heading">
      {children}
    </Text>
  );
}

/** The page's outline while the product loads. */
/** While the page is read. Opened from a card, what the card said is already there, where the page has it. */
function ProductSkeleton({ card, photo }: { card?: ListingCard; photo?: string | null }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  if (card) {
    const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
    const height = Math.round(viewport.width * (photo ? 1 : 0.6)) + insets.top;
    return (
      <SkeletonGroup label={t("simulationFlow.loading")}>
        <View style={{ height, paddingTop: insets.top, backgroundColor: colors.stage }} className="items-center justify-center">
          {photo ? (
            <Image source={{ uri: photo }} style={{ width: viewport.width, height: viewport.width }} contentFit="contain" accessible={false} />
          ) : (
            <SymbolView name={categoryIcon(card.icon)} size={viewport.width * 0.22} weight="ultraLight" tintColor={colors.mark} style={{ marginBottom: 12 }} />
          )}
        </View>
        <Block first>
          {/* The page opens on one size; with several, its price may not be the card's. */}
          <View className="h-[29px] justify-center">
            {card.sizeCount > 1 ? (
              <Skeleton height={22} width="30%" />
            ) : (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[24px] text-heading">
                {formatMad(card.price, locale)}
              </Text>
            )}
          </View>
          {/* "Best price of 3 shops" goes here. */}
          {card.shopCount > 1 && <Skeleton height={16} width="40%" className="mt-1.5" />}
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.15} className="mt-3 text-left font-sans-semibold text-[20px] leading-[27px] text-heading">
            {card.name}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="mt-1.5 text-left font-sans-medium text-[14px] text-mark">
            {card.brand}
          </Text>
        </Block>
        <Block>
          <Skeleton height={44} radius={12} />
        </Block>
        <Block>
          <Skeleton height={90} radius={12} />
        </Block>
      </SkeletonGroup>
    );
  }
  return (
    <SkeletonGroup label={t("simulationFlow.loading")}>
      <Skeleton height={viewport.width + insets.top} radius={0} />
      <View className="gap-3 px-4 pt-5">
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
