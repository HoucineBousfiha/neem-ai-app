import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { imageKitUrl } from "@/lib/imagekit";
import { addFromCard, useCartQuantity } from "@/lib/marketplace/cart";
import { type ListingCard, productHref } from "@/lib/marketplace/catalog";
import { useCityNames } from "@/lib/marketplace/city-names";
import { useFavorites, useToggleFavorite } from "@/lib/marketplace/favorites";
import { formatMad, isMarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { categoryIcon } from "./category-icon";
import { LocationPin } from "./location-pin";

/** Space between two cards of a grid or a rail. */
export const CARD_GAP = 10;

/** The width of a card in a two-column grid that fills `width`. */
export const gridCardWidth = (width: number) => Math.floor((width - CARD_GAP) / 2);

/**
 * The one product card, the same everywhere: a square photo, the name, who makes and sells it, then
 * the price with a small cart beside it. Tapping anywhere opens the product; the heart keeps it and
 * the cart adds it, then shows how many are in (a tap changes that, in the quick add sheet). "AI Simulate" says the product can be previewed
 * on the skin, from its page. It wires itself to the cart and the favorites, so a page only lays
 * cards out.
 */
export function ProductCard({
  product,
  width,
  hideShop = false,
}: {
  product: ListingCard;
  width: number;
  /** On the shop's own page, where every card would repeat its name. */
  hideShop?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const favourite = useFavorites().has(product.slug);
  const toggleFavourite = useToggleFavorite();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const discount = product.compareAtPrice ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
  const inCart = useCartQuantity(product.offerVariantId);
  // Not delivered to the buyer's city: where it goes, in place of the rating and the cart.
  const names = useCityNames();
  const deliversTo = product.cities ? names.deliversTo(product.cities) : null;
  const open = () => router.push(productHref(product.slug));

  return (
    <View
      className="overflow-hidden rounded-[14px]"
      style={{ width, backgroundColor: colors.marketCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}
    >
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t("market.card.open", { name: product.name, brand: product.brand, price: formatMad(product.price, locale), shop: product.shop.name }) + (deliversTo ? `, ${deliversTo}` : "")}
        onPress={open}
        className="active:opacity-80"
      >
        <View className="items-center justify-center" style={{ height: width, backgroundColor: colors.stage }}>
          {product.imagePath ? (
            <Image source={{ uri: imageKitUrl(product.imagePath, { width }) }} style={{ width, height: width }} contentFit="cover" accessible={false} />
          ) : (
            <SymbolView name={categoryIcon(product.icon)} size={width * 0.3} weight="light" tintColor={colors.mark} />
          )}
          <View pointerEvents="none" className="absolute bottom-2 end-2 start-2 flex-row items-center gap-1">
            {discount > 0 && (
              <View className="rounded-[6px] px-1.5 py-[3px]" style={{ backgroundColor: colors.danger }}>
                <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[11px] text-white">
                  −{discount}%
                </Text>
              </View>
            )}
            {product.simulatable && (
              <View className="shrink rounded-[6px] px-1.5 py-[3px]" style={{ backgroundColor: colors.marketBadge }}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[11px] text-heading">
                  {t("market.card.aiSimulate")}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View className="px-2.5 pt-2">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] leading-[19px] text-foreground">
            {product.name}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
            {hideShop ? product.brand : `${product.brand} · ${product.shop.name}`}
          </Text>
          {/* Buyers' ratings. The row keeps its height without one, so cards side by side line up. */}
          <View className="mt-1 h-[16px] flex-row items-center gap-1">
            {deliversTo ? (
              <>
                <LocationPin size={12} color={colors.mark} />
                <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="shrink text-left font-sans-medium text-[12px] text-mark">
                  {deliversTo}
                </Text>
              </>
            ) : product.ratingAvg !== null ? (
              <>
                <SymbolView name={{ ios: "star.fill", android: "star" }} size={11} tintColor={colors.plusHoney} />
                <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[12px] text-foreground">
                  {(product.ratingAvg / 100).toFixed(1)}
                </Text>
                <Text maxFontSizeMultiplier={1.1} className="text-left font-sans text-[12px] text-foreground-muted">
                  ({product.ratingCount})
                </Text>
              </>
            ) : (
              <Text maxFontSizeMultiplier={1.1} className="text-left font-sans text-[12px] text-foreground-muted">
                {t(product.shopCount === 1 ? "market.card.shopsOne" : "market.card.shopsMany", { count: product.shopCount })}
              </Text>
            )}
          </View>
          {/* Room for the cart at the end; the old price sits above, so long prices never collide. */}
          <View className="h-[52px] justify-center pe-12">
            {product.compareAtPrice ? (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-left font-sans text-[12px] leading-[15px] text-foreground-muted line-through">
                {formatMad(product.compareAtPrice, locale)}
              </Text>
            ) : null}
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[16px] leading-[21px] text-heading">
              {formatMad(product.price, locale)}
            </Text>
          </View>
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={favourite ? t("market.card.unfavourite") : t("market.card.favourite")}
        accessibilityState={{ selected: favourite }}
        hitSlop={6}
        onPress={() => toggleFavourite(product.slug)}
        className="absolute end-1.5 top-1.5 h-8 w-8 items-center justify-center rounded-full active:opacity-60"
        style={{ backgroundColor: colors.marketCard }}
      >
        <SymbolView
          name={favourite ? { ios: "heart.fill", android: "favorite" } : { ios: "heart", android: "favorite_border" }}
          size={17}
          weight="medium"
          tintColor={favourite ? colors.danger : colors.heading}
        />
      </Pressable>

      {!deliversTo && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={inCart > 0 ? t("market.quickAdd.change", { count: inCart }) : t("market.card.addToCart")}
          hitSlop={8}
          onPress={() => addFromCard(product, inCart)}
          className="absolute bottom-2.5 end-2 h-[36px] w-[36px] items-center justify-center rounded-full active:opacity-60"
          style={{ borderWidth: 1.5, borderColor: colors.brand, backgroundColor: inCart > 0 ? colors.brand : "transparent" }}
        >
          {inCart > 0 ? (
            <Text maxFontSizeMultiplier={1} className="text-center font-sans-semibold text-[15px] text-on-brand">
              {inCart}
            </Text>
          ) : (
            <SymbolView name={{ ios: "cart.badge.plus", android: "add_shopping_cart" }} size={17} weight="semibold" tintColor={colors.mark} />
          )}
        </Pressable>
      )}
    </View>
  );
}

/** A row of cards that runs edge to edge, its first card on the page's margin (`gutter`). */
export function ProductRail({ products, cardWidth, gutter, hideShop }: { products: ListingCard[]; cardWidth: number; gutter: number; hideShop?: boolean }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // One direction per swipe: sideways moves the rail, up and down moves the page.
      directionalLockEnabled
      alwaysBounceVertical={false}
      contentContainerStyle={{ gap: CARD_GAP, paddingHorizontal: gutter, paddingTop: 8 }}
    >
      {products.map((product) => (
        <ProductCard key={product.slug} product={product} width={cardWidth} hideShop={hideShop} />
      ))}
    </ScrollView>
  );
}

/** Two columns of cards. `width` is the room the grid has. */
export function ProductGrid({ products, width, hideShop }: { products: ListingCard[]; width: number; hideShop?: boolean }) {
  const card = gridCardWidth(width);
  return (
    <View className="flex-row flex-wrap" style={{ gap: CARD_GAP }}>
      {products.map((product) => (
        <ProductCard key={product.slug} product={product} width={card} hideShop={hideShop} />
      ))}
    </View>
  );
}

export function ProductGridSkeleton({ width, count = 4 }: { width: number; count?: number }) {
  const { t } = useTranslation();
  const card = gridCardWidth(width);
  return (
    <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row flex-wrap" style={{ gap: CARD_GAP }}>
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} width={card} />
      ))}
    </SkeletonGroup>
  );
}

/** The card's outline while listings load (inside a SkeletonGroup). */
export function ProductCardSkeleton({ width }: { width: number }) {
  const colors = useThemeColors();
  return (
    <View
      style={{ width, backgroundColor: colors.marketCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}
      className="overflow-hidden rounded-[14px]"
    >
      <Skeleton height={width} radius={0} />
      <View className="gap-2 px-2.5 pb-4 pt-3">
        <Skeleton height={13} width="85%" />
        <Skeleton height={11} width="55%" />
        <Skeleton height={17} width="45%" className="mt-2" />
      </View>
    </View>
  );
}
