import { type Href, router, useIsFocused } from "expo-router";
import type { TFunction } from "i18next";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { LocationPin } from "@/components/market/location-pin";
import { ProductGrid, ProductGridSkeleton } from "@/components/market/product-card";
import { SectionTitle } from "@/components/market/section-title";
import { TrustStrip } from "@/components/market/trust-strip";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { selectionHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { type LocalLine, type LocalShop, removeFromCart, restoreToCart, setCartQuantity, usePricedCart } from "@/lib/marketplace/cart";
import { setCartOnScreen } from "@/lib/marketplace/cart-flight";
import { productHref, shopHref, shopInitials, useHomeFeed } from "@/lib/marketplace/catalog";
import { openExplore } from "@/lib/marketplace/explore";
import { useMarketCity } from "@/lib/marketplace/city";
import { openDeliveryCity } from "@/lib/marketplace/city-names";
import { useCartSuggestions } from "@/lib/marketplace/suggestions";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { formatMad, isMarketLocale, type MarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const THUMB = 76;
const SHOP_AVATAR = 34;
const layout = LinearTransition.duration(240);

/**
 * The cart (PLAN.md 7.2), open to guests: everything grouped by shop, since each shop delivers its own
 * order. Every group shows its lines with a stepper and its delivery to the buyer's city, then the
 * summary, and Checkout stays in reach at the bottom. The same cart shows in its tab and as a page
 * opened from a product (src/app/cart.tsx); `bottomSpace` is what the frame needs under Checkout.
 */
export function CartView({ bottomSpace }: { bottomSpace: number }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const priced = usePricedCart();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const { pull, refreshing, onScroll, refreshControl } = useNeemRefresh(priced.status === "ready" ? priced.refresh : undefined);
  const ready = priced.status === "ready" ? priced.cart : null;
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    setCartOnScreen(true);
    return () => setCartOnScreen(false);
  }, [focused]);

  return (
    <View className="flex-1">
      <Animated.ScrollView
        className="flex-1"
        onScroll={onScroll}
        scrollEventThrottle={16}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: (ready ? 0 : bottomSpace) + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <PullIndicator pull={pull} refreshing={refreshing} center={8} />
        {priced.status === "empty" ? (
          <EmptyCart />
        ) : (
          <View className="pt-1">
            <DeliveringTo />
            {priced.status === "loading" ? (
              <CartSkeleton />
            ) : priced.status === "error" ? (
              <View className="mt-3">
                <ErrorState body={t("market.cart.loadFailed")} onRetry={priced.retry} />
              </View>
            ) : (
              <>
                {priced.cart.pending > 0 && (
                  <SkeletonGroup label={t("market.cart.updating")} className="mt-3">
                    <GlassSurface radius={14} elevated={false} className="p-4">
                      <LineSkeleton />
                    </GlassSurface>
                  </SkeletonGroup>
                )}
                {priced.cart.shops.map((shop) => (
                  <Animated.View key={shop.shop.slug} layout={layout} exiting={FadeOut.duration(160)} className="mt-3">
                    <ShopGroup shop={shop} locale={locale} />
                  </Animated.View>
                ))}
                {/* One shop: its card already says it all, and the total is in the bar. */}
                {priced.cart.shops.length > 1 && (
                  <Animated.View layout={layout} className="mt-3">
                    <Summary
                      locale={locale}
                      subtotal={priced.cart.subtotal}
                      delivery={priced.cart.shops.every((shop) => shop.delivery.delivers) ? priced.cart.deliveryTotal : null}
                      total={priced.cart.grandTotal}
                      orderable={priced.cart.orderable}
                      pending={priced.cart.pending > 0}
                    />
                  </Animated.View>
                )}
                <Animated.View layout={layout} className="mt-4">
                  <TrustStrip />
                </Animated.View>
              </>
            )}
          </View>
        )}
        {/* Its own block: what is on screen stays put when an added product makes the cart above taller. */}
        <View>{ready && <Suggestions />}</View>
      </Animated.ScrollView>
      {ready && (
        <View className="bg-canvas px-4 pt-3" style={{ paddingBottom: bottomSpace + 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          <CheckoutBar locale={locale} total={ready.grandTotal} orderable={ready.orderable} />
        </View>
      )}
    </View>
  );
}

/** Fixed under the cart: the total, then the forest Checkout (off until every line can be ordered). */
function CheckoutBar({ locale, total, orderable }: { locale: MarketLocale; total: number; orderable: boolean }) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-4">
      <View className="flex-1">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
          {t("market.cart.total")}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[20px] text-heading">
          {formatMad(total, locale)}
        </Text>
      </View>
      <View className="flex-[1.2]">
        <PrimaryButton
          label={t("market.cart.checkout")}
          disabled={!orderable}
          onPress={() => router.push("/checkout" as Href)}
        />
      </View>
    </View>
  );
}

/** Nothing in it yet: where to start, then products to add at once. */
function EmptyCart() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const city = useMarketCity();
  const { state: feed } = useHomeFeed(city);
  return (
    <View>
      <View className="items-center px-6 pb-8 pt-8">
        <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[20px] leading-[26px] text-heading">
          {t("market.cart.emptyTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mb-5 mt-1.5 text-center font-sans text-[15px] leading-[21px] text-foreground-muted">
          {t("market.cart.emptyBody")}
        </Text>
        <View>
          <PrimaryButton compact label={t("market.cart.explore")} onPress={() => openExplore()} />
        </View>
      </View>
      {feed.status === "ready" && feed.data.popular.length > 0 && (
        <>
          <SectionTitle>{t("market.home.gridTitle")}</SectionTitle>
          <View className="mt-2">
            <ProductGrid products={feed.data.popular} width={width - 24} />
          </View>
        </>
      )}
    </View>
  );
}

/** Products that go with the cart, right under it, each one tap away from joining it. */
function Suggestions() {
  const { t } = useTranslation();
  const width = useWindowDimensions().width - 24;
  const { products, loading } = useCartSuggestions();
  if (!loading && (products === null || products.length === 0)) return null;
  return (
    <View className="mt-7">
      <SectionTitle>{t("market.cart.recommended")}</SectionTitle>
      <View className="mt-2">{products ? <ProductGrid products={products} width={width} /> : <ProductGridSkeleton width={width} />}</View>
    </View>
  );
}

/** Takes a line out, with a way back: a bin is easy to hit by mistake. */
function removeLine(line: LocalLine, t: TFunction) {
  selectionHaptic();
  removeFromCart(line.offerVariantId);
  alerts.info({
    id: "cart-removed",
    title: t("market.cart.removed"),
    message: line.product.name,
    quiet: true,
    action: { label: t("market.cart.undo"), onPress: () => restoreToCart(line.offerVariantId, line.quantity) },
  });
}

/** The city every delivery fee below is for, and the way to change it. */
function DeliveringTo() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const city = useMarketCity();
  const meta = useMarketplaceMeta();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const names = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  const name = names ? pickLocalized(names, locale) : "";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("market.cart.deliveringTo", { city: name })}
      accessibilityHint={t("market.shopPage.changeCity")}
      onPress={() => openDeliveryCity()}
      className={`flex-row items-center gap-2 self-start rounded-full px-3.5 py-2 ${GLASS_LITE}`}
    >
      {({ pressed }) => (
        <View className="flex-row items-center gap-1.5" style={{ opacity: pressed ? 0.6 : 1 }}>
          <LocationPin size={15} color={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-foreground">
            {t("market.cart.deliveringTo", { city: name })}
          </Text>
          <SymbolView name={{ ios: "chevron.down", android: "expand_more" }} size={12} weight="semibold" tintColor={colors.foregroundMuted} />
        </View>
      )}
    </Pressable>
  );
}

/** One shop's order: its header, its lines, then its delivery and total. */
function ShopGroup({ shop, locale }: { shop: LocalShop; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const delivery = shop.delivery;
  const eta = delivery.delivers && delivery.etaDays ? (delivery.etaDays <= 1 ? t("market.product.etaOne") : t("market.product.etaMany", { count: delivery.etaDays })) : null;

  return (
    <GlassSurface radius={14} className="px-4 pb-4 pt-3.5">
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(shopHref(shop.shop.slug))}
        className="flex-row items-center gap-2.5"
        hitSlop={6}
      >
        {({ pressed }) => (
          <>
            {shop.shop.logoPath ? (
              <Image
                source={{ uri: imageKitUrl(shop.shop.logoPath, { width: SHOP_AVATAR * 3 }) }}
                style={{ width: SHOP_AVATAR, height: SHOP_AVATAR, borderRadius: SHOP_AVATAR / 2, opacity: pressed ? 0.6 : 1 }}
                contentFit="cover"
                accessible={false}
              />
            ) : (
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: SHOP_AVATAR,
                  height: SHOP_AVATAR,
                  opacity: pressed ? 0.6 : 1,
                  backgroundColor: colors.brand,
                }}
              >
                <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[13px] text-on-brand">
                  {shopInitials(shop.shop.name)}
                </Text>
              </View>
            )}
            <View className="flex-1 flex-row items-center gap-1" style={{ opacity: pressed ? 0.6 : 1 }}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[16px] text-heading">
                {shop.shop.name}
              </Text>
              {shop.shop.verified && (
                <View accessible accessibilityLabel={t("market.shop.verified")}>
                  <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={15} tintColor={colors.mark} />
                </View>
              )}
              <SymbolView
                name={{ ios: "chevron.forward", android: "chevron_right" }}
                size={12}
                weight="semibold"
                tintColor={colors.foregroundMuted}
                style={{ marginStart: 2, transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
              />
            </View>
          </>
        )}
      </Pressable>

      {shop.lines.map((line) => (
        <Animated.View key={line.offerVariantId} layout={layout} entering={FadeIn.duration(200)} exiting={FadeOut.duration(160)}>
          <View className="my-3.5 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />
          <LineRow line={line} locale={locale} />
        </Animated.View>
      ))}

      <Animated.View layout={layout}>
        <View className="my-3.5 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />
        {delivery.delivers ? (
          <>
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-2">
                <SymbolView name={{ ios: "shippingbox", android: "package_2" }} size={15} tintColor={colors.mark} />
                <Text maxFontSizeMultiplier={1.2} className="shrink text-left font-sans text-[14px] text-foreground">
                  {eta ? t("market.cart.deliveryEta", { eta }) : t("market.cart.delivery")}
                </Text>
              </View>
              <Text maxFontSizeMultiplier={1.2} className={`text-left font-sans-semibold text-[14px] ${delivery.free ? "text-mark" : "text-foreground"}`}>
                {delivery.free ? t("market.product.deliveryFreeShort") : formatMad(delivery.fee, locale)}
              </Text>
            </View>
            {delivery.freeOver !== null && <FreeDeliveryNudge subtotal={shop.subtotal} freeOver={delivery.freeOver} locale={locale} />}
          </>
        ) : (
          <NoDelivery />
        )}
        <View className="mt-3 flex-row items-center justify-between">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-foreground-muted">
            {t("market.cart.shopTotal")}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
            {formatMad(shop.total, locale)}
          </Text>
        </View>
      </Animated.View>
    </GlassSurface>
  );
}

function LineRow({ line, locale }: { line: LocalLine; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const blocked = line.problem === "unavailable" || line.problem === "out_of_stock";
  const problem =
    line.problem === "unavailable"
      ? t("market.cart.unavailable")
      : line.problem === "out_of_stock"
        ? t("market.cart.outOfStock")
        : line.problem === "not_enough_stock"
          ? t("market.cart.onlyLeft", { count: line.available })
          : null;

  return (
    <View className="flex-row gap-3">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={line.product.name}
        onPress={() => router.push(productHref(line.product.slug))}
        className="items-center justify-center overflow-hidden rounded-[10px]"
        style={{
          width: THUMB,
          height: THUMB,
          opacity: blocked ? 0.5 : 1,
          backgroundColor: colors.stage,
        }}
      >
        {line.product.imagePath ? (
          <Image source={{ uri: imageKitUrl(line.product.imagePath, { width: THUMB * 3 }) }} style={{ width: THUMB, height: THUMB }} contentFit="cover" accessible={false} />
        ) : (
          <SymbolView name={categoryIcon(line.product.icon)} size={30} weight="light" tintColor={colors.mark} />
        )}
      </Pressable>

      <View className="flex-1">
        <Pressable accessibilityRole="link" onPress={() => router.push(productHref(line.product.slug))}>
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
            {line.product.name}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
            {line.product.brand} · {line.variantLabel}
          </Text>
        </Pressable>
        {problem && (
          <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans-medium text-[13px]" style={{ color: colors.danger }}>
            {problem}
          </Text>
        )}
        <View className="mt-2 flex-row items-center justify-between gap-2">
          <View className="shrink">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
              {formatMad(line.lineTotal, locale)}
            </Text>
            {line.quantity > 1 ? (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
                {t("market.cart.each", { price: formatMad(line.unitPrice, locale) })}
              </Text>
            ) : line.compareAtPrice ? (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted line-through">
                {formatMad(line.compareAtPrice, locale)}
              </Text>
            ) : null}
          </View>
          {blocked ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => removeLine(line, t)}
              className={`h-9 flex-row items-center gap-1.5 rounded-full px-3.5 ${GLASS_LITE}`}
            >
              <SymbolView name={{ ios: "trash", android: "delete" }} size={13} tintColor={colors.foreground} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-foreground">
                {t("market.cart.remove")}
              </Text>
            </Pressable>
          ) : (
            <Stepper line={line} />
          )}
        </View>
      </View>
    </View>
  );
}

/** − quantity +, the minus becoming a bin at one. Capped at what the shop can sell. */
function Stepper({ line }: { line: LocalLine }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const change = (quantity: number) => {
    selectionHaptic();
    setCartQuantity(line.offerVariantId, quantity);
  };
  const atMax = line.quantity >= line.max;
  return (
    <View className={`h-9 flex-row items-center rounded-full ${GLASS_LITE}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={line.quantity === 1 ? t("market.cart.remove") : t("market.cart.decrease")}
        onPress={() => (line.quantity === 1 ? removeLine(line, t) : change(line.quantity - 1))}
        hitSlop={6}
        className="h-9 w-9 items-center justify-center"
      >
        {({ pressed }) => (
          <SymbolView
            name={line.quantity === 1 ? { ios: "trash", android: "delete" } : { ios: "minus", android: "remove" }}
            size={line.quantity === 1 ? 13 : 12}
            weight="semibold"
            tintColor={colors.foreground}
            style={{ opacity: pressed ? 0.5 : 1 }}
          />
        )}
      </Pressable>
      <Text
        accessibilityLabel={t("market.cart.quantity", { count: line.quantity })}
        maxFontSizeMultiplier={1.2}
        className="min-w-[20px] text-center font-sans-semibold text-[15px] text-heading"
      >
        {line.quantity}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("market.cart.increase")}
        accessibilityState={{ disabled: atMax }}
        disabled={atMax}
        onPress={() => change(line.quantity + 1)}
        hitSlop={6}
        className="h-9 w-9 items-center justify-center"
      >
        {({ pressed }) => (
          <SymbolView
            name={{ ios: "plus", android: "add" }}
            size={12}
            weight="semibold"
            tintColor={colors.foreground}
            style={{ opacity: atMax ? 0.3 : pressed ? 0.5 : 1 }}
          />
        )}
      </Pressable>
    </View>
  );
}

/** How far this shop's order is from free delivery, as a thin bar; a quiet tick once it's there. */
function FreeDeliveryNudge({ subtotal, freeOver, locale }: { subtotal: number; freeOver: number; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reached = subtotal >= freeOver;
  const progress = Math.min(1, subtotal / freeOver);
  return (
    <View className="mt-2.5">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
        {reached ? t("market.cart.freeReached") : t("market.cart.freeNudge", { amount: formatMad(freeOver - subtotal, locale) })}
      </Text>
      {!reached && (
        <View className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: colors.searchFieldEdge }}>
          <Animated.View layout={layout} className="h-full rounded-full bg-brand" style={{ width: `${progress * 100}%` }} />
        </View>
      )}
    </View>
  );
}

function NoDelivery() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const city = useMarketCity();
  const meta = useMarketplaceMeta();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const names = meta.status === "ready" ? meta.meta.cities.find((entry) => entry.id === city)?.names : undefined;
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-1 flex-row items-center gap-2">
        <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={15} tintColor={colors.danger} />
        <Text maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-medium text-[14px]" style={{ color: colors.danger }}>
          {t("market.product.noDelivery", { city: names ? pickLocalized(names, locale) : "" })}
        </Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => openDeliveryCity()} hitSlop={8}>
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
          {t("market.shopPage.changeCity")}
        </Text>
      </Pressable>
    </View>
  );
}

function Summary({
  locale,
  subtotal,
  delivery,
  total,
  orderable,
  pending,
}: {
  locale: MarketLocale;
  subtotal: number;
  /** null when a shop doesn't deliver to the city (there's no fee to show). */
  delivery: number | null;
  total: number;
  orderable: boolean;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const row = (label: string, value: string) => (
    <View className="flex-row items-center justify-between">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[15px] text-foreground-muted">
        {label}
      </Text>
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] text-foreground">
        {value}
      </Text>
    </View>
  );
  return (
    <GlassSurface radius={14} className="p-4">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] text-heading">
        {t("market.cart.summary")}
      </Text>
      <View className="mt-3 gap-2">
        {row(t("market.cart.subtotal"), formatMad(subtotal, locale))}
        {row(t("market.cart.delivery"), delivery === null ? "—" : delivery === 0 ? t("market.product.deliveryFreeShort") : formatMad(delivery, locale))}
      </View>
      <View className="my-3 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />
      <View className="flex-row items-end justify-between">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
          {t("market.cart.total")}
        </Text>
        <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
          {formatMad(total, locale)}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
        {orderable || pending ? t("market.cart.ordersNote") : t("market.cart.fixFirst")}
      </Text>
    </GlassSurface>
  );
}

function LineSkeleton() {
  return (
    <View className="flex-row gap-3">
      <Skeleton width={THUMB} height={THUMB} radius={18} />
      <View className="flex-1 gap-2 pt-1">
        <Skeleton width="80%" height={14} />
        <Skeleton width="50%" height={12} />
        <View className="mt-2 flex-row items-center justify-between">
          <Skeleton width={70} height={14} />
          <Skeleton width={96} height={36} radius={18} />
        </View>
      </View>
    </View>
  );
}

function CartSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("market.cart.updating")} className="mt-4 gap-4">
      <GlassSurface radius={14} elevated={false} className="gap-4 p-4">
        <View className="flex-row items-center gap-2.5">
          <Skeleton width={SHOP_AVATAR} height={SHOP_AVATAR} radius={SHOP_AVATAR / 2} />
          <Skeleton width={120} height={14} />
        </View>
        <LineSkeleton />
        <LineSkeleton />
      </GlassSurface>
      <GlassSurface radius={14} elevated={false} className="gap-3 p-4">
        <Skeleton width={140} height={18} />
        <Skeleton height={14} />
        <Skeleton height={14} />
        <Skeleton height={52} radius={26} />
      </GlassSurface>
    </SkeletonGroup>
  );
}
