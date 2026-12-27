import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { CartStepperButton } from "@/components/market/cart-stepper-button";
import { categoryIcon } from "@/components/market/category-icon";
import { SizeChips } from "@/components/market/size-chips";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { selectionHaptic, successHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { addToCart } from "@/lib/marketplace/cart";
import { productHref, useProduct } from "@/lib/marketplace/catalog";
import { useShownCities } from "@/lib/marketplace/city";
import { useCityNames } from "@/lib/marketplace/city-names";
import { awaySeller, canSell, citiesSelling, firstSize, sellersOf } from "@/lib/marketplace/offer-choice";
import { quickAddCard, quickAddOverCart } from "@/lib/marketplace/quick-add";
import { formatMad, isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const PHOTO = 84;

/**
 * Quick add (PLAN.md 7.9): from any card, the size and the quantity in a small sheet, without leaving
 * the page. The best price for the chosen size is picked, as on the product page, which is one tap away
 * for everything else.
 */
export default function QuickAdd() {
  const { slug, shop: from } = useLocalSearchParams<{ slug: string; shop?: string }>();
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const names = useCityNames();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const card = quickAddCard(slug ?? "");
  const { state } = useProduct(slug, useShownCities());
  const found = state.status === "ready" ? state.data : null;
  const product = useMemo(() => {
    const own = from ? found?.offers.filter((offer) => offer.shop.slug === from) : undefined;
    return found && own?.some((offer) => offer.variants.some((variant) => canSell(offer, variant.variantId))) ? { ...found, offers: own } : found;
  }, [found, from]);

  const [picked, setPicked] = useState<string | null>(null);
  const sizeId = picked ?? (product ? firstSize(product, card?.offerVariantId) : null);
  const seller = product && sizeId ? (sellersOf(product, sizeId)[0] ?? null) : null;
  // In stock, only not delivered here: say that, and where it goes.
  const away = product && sizeId ? awaySeller(product, sizeId) : null;
  const offered = seller?.variants.find((variant) => variant.variantId === sizeId);
  const price = offered?.price ?? away?.variants.find((variant) => variant.variantId === sizeId)?.price ?? card?.price;
  const compareAt = offered ? offered.compareAtPrice : card?.compareAtPrice;
  const shop = seller?.shop.name ?? card?.shop.name;
  const name = product?.name ?? card?.name ?? "";
  const imagePath = product ? (product.images[0]?.path ?? null) : (card?.imagePath ?? null);
  const delivery = seller?.delivery;

  // The sheet closes first, so the page opens full screen and Back returns to where the sheet was.
  const leaveTo = (href: Href) => {
    router.back();
    router.push(href);
  };

  return (
    <View className="px-4 pt-7" style={{ backgroundColor: colors.marketCard, paddingBottom: Platform.OS === "ios" ? 4 : insets.bottom + 8 }}>
      <View className="flex-row gap-3.5">
        <View className="items-center justify-center overflow-hidden rounded-[12px]" style={{ width: PHOTO, height: PHOTO, backgroundColor: colors.stage }}>
          {imagePath ? (
            <Image source={{ uri: imageKitUrl(imagePath, { width: PHOTO }) }} style={{ width: PHOTO, height: PHOTO }} contentFit="cover" accessible={false} />
          ) : (
            <SymbolView name={categoryIcon(product?.category.icon ?? card?.icon ?? null)} size={32} weight="light" tintColor={colors.mark} />
          )}
        </View>
        <View className="flex-1 pt-0.5">
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] leading-[20px] text-foreground">
            {name}
          </Text>
          <View className="mt-1 flex-row flex-wrap items-baseline gap-x-2">
            {price !== undefined && (
              <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
                {formatMad(price, locale)}
              </Text>
            )}
            {compareAt ? (
              <Text maxFontSizeMultiplier={1.1} className="text-left font-sans text-[13px] text-foreground-muted line-through">
                {formatMad(compareAt, locale)}
              </Text>
            ) : null}
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t("market.quickAdd.close")} hitSlop={10} onPress={() => router.back()} className="h-9 w-9 items-center justify-center active:opacity-60">
          <SymbolView name={{ ios: "xmark", android: "close" }} size={16} weight="semibold" tintColor={colors.heading} />
        </Pressable>
      </View>

      {state.status === "error" ? (
        <Pressable accessibilityRole="button" onPress={state.retry} className="mt-5 active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-mark">
            {t("market.quickAdd.failed")}
          </Text>
        </Pressable>
      ) : product === null ? (
        // The height the sizes and the shop take, so the sheet doesn't grow under the finger.
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-5">
          {(card?.sizeCount ?? 1) > 1 && (
            <View className="mb-4 flex-row gap-2">
              <Skeleton width={96} height={56} radius={12} />
              <Skeleton width={96} height={56} radius={12} />
            </View>
          )}
          <Skeleton width="70%" height={18} />
        </SkeletonGroup>
      ) : (
        <View className="mt-5">
          {product.variants.length > 1 && (
            <View className="mb-4">
              <SizeChips
                product={product}
                selected={sizeId}
                locale={locale}
                onSelect={(id) => {
                  selectionHaptic();
                  setPicked(id);
                }}
              />
            </View>
          )}
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[14px] leading-[18px] text-foreground-muted">
            {offered && shop
              ? delivery?.delivers
                ? delivery.free
                  ? t("market.product.barDeliveryFree", { shop })
                  : t("market.product.barDeliveryFee", { shop, fee: formatMad(delivery.fee, locale) })
                : shop
              : away && product && sizeId
                ? `${t("market.product.notHere", { city: names.delivery })} · ${names.deliversTo(citiesSelling(product, sizeId))}`
                : t("market.product.outOfStock")}
          </Text>
        </View>
      )}

      <View className="mt-5">
        <CartStepperButton
          offerVariantId={product ? offered?.offerVariantId : undefined}
          label={t("market.product.addToCart")}
          onOpenCart={() => (quickAddOverCart() ? router.back() : leaveTo("/cart" as Href))}
          onAdd={() => {
            if (!offered) return;
            successHaptic();
            addToCart(offered.offerVariantId);
          }}
        />
      </View>
      <Pressable accessibilityRole="link" onPress={() => leaveTo(productHref(slug ?? ""))} className="h-12 items-center justify-center active:opacity-60">
        <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[15px] text-mark">
          {t("market.quickAdd.details")}
        </Text>
      </Pressable>
    </View>
  );
}
