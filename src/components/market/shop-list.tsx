import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { categoryIcon } from "@/components/market/category-icon";
import { DealFlame } from "@/components/market/deal-flame";
import { useExploreLabels } from "@/components/market/explore-labels";
import { LocationPin } from "@/components/market/location-pin";
import { CARD_GAP } from "@/components/market/product-card";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { imageKitUrl } from "@/lib/imagekit";
import { shopHref } from "@/lib/marketplace/catalog";
import { useCityNames } from "@/lib/marketplace/city-names";
import type { ShopResults, useShopResults } from "@/lib/marketplace/explore";
import { pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

type Listing = ShopResults["shops"][number];

const PADDING = 12;
const PHOTO_GAP = 6;
/** Photos across a card. */
const PHOTOS = 3;
const photoSize = (width: number) => Math.floor((width - PADDING * 2 - PHOTO_GAP * (PHOTOS - 1)) / PHOTOS);

/** Explore's shops (PLAN.md 7.16), one under the other, with what each of them sells. */
export function ShopList({
  results,
  width,
  narrowed,
  onAllCities,
}: {
  results: ReturnType<typeof useShopResults>;
  width: number;
  /** Verified or Deals is on: none found is about them, not the category. */
  narrowed: boolean;
  /** Undefined while every city already shows. */
  onAllCities?: () => void;
}) {
  const { t } = useTranslation();
  const { shownPlace } = useCityNames();
  const { state, stale } = results;
  if (state.status === "loading") return <ShopListSkeleton width={width} />;
  if (state.status === "error") return <ErrorState body={t("market.shops.loadFailed")} onRetry={state.retry} />;
  if (state.data.shops.length === 0)
    return (
      <View className="items-center px-2 py-12" style={{ opacity: stale ? 0.5 : 1 }}>
        <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[17px] leading-[23px] text-heading">
          {t(narrowed ? "market.shops.noneTitle" : "market.shops.emptyTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
          {narrowed || !onAllCities ? t("market.shops.noneBody") : t("market.shops.emptyBody", { city: shownPlace })}
        </Text>
        {onAllCities && (
          <View className="mt-4">
            <PrimaryButton compact label={t("market.city.showAll")} onPress={onAllCities} />
          </View>
        )}
      </View>
    );
  return (
    <View style={{ gap: CARD_GAP, opacity: stale ? 0.5 : 1 }}>
      {state.data.shops.map((shop) => (
        <ShopListCard key={shop.slug} shop={shop} width={width} />
      ))}
    </View>
  );
}

function ShopListCard({ shop, width }: { shop: Listing; width: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const labels = useExploreLabels();
  const { deliversTo } = useCityNames();
  const photo = photoSize(width);
  const rating = shop.ratingAvg !== null ? (shop.ratingAvg / 100).toFixed(1) : null;
  const city = shop.city ? pickLocalized(shop.city, labels.locale) : "";
  const products = t(shop.productCount === 1 ? "market.explore.resultsOne" : "market.explore.resultsMany", { count: shop.productCount });
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[shop.name, shop.verified && t("market.shop.verified"), rating, products, city, shop.cities && deliversTo(shop.cities), shop.deals && labels.deals].filter(Boolean).join(", ")}
      onPress={() => router.push(shopHref(shop.slug))}
      style={{ width, padding: PADDING, backgroundColor: colors.marketCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}
      className="rounded-[14px] active:opacity-70"
    >
      <View className="flex-row items-center gap-2.5">
        <ChatAvatar name={shop.name} logoPath={shop.logoPath} size={46} />
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-1">
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[15px] text-heading">
              {shop.name}
            </Text>
            {shop.verified && <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={14} tintColor={colors.mark} />}
          </View>
          <View className="flex-row items-center gap-1">
            {rating && <SymbolView name={{ ios: "star.fill", android: "star" }} size={11} tintColor={colors.plusHoney} />}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans text-[13px] text-foreground-muted">
              {[rating, city].filter(Boolean).join(" · ")}
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans text-[13px] text-foreground-muted">
              {products}
            </Text>
            {shop.deals && (
              <View className="flex-row items-center gap-1">
                <DealFlame size={13} />
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-heading">
                  {labels.deals}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>
      {shop.cities && (
        <View className="mt-2 flex-row items-center gap-1">
          <LocationPin size={13} color={colors.mark} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-medium text-[13px] text-mark">
            {deliversTo(shop.cities)}
          </Text>
        </View>
      )}
      {shop.products.length > 0 && (
        <View className="mt-3 flex-row" style={{ gap: PHOTO_GAP }}>
          {shop.products.slice(0, PHOTOS).map((product) => (
            <View key={product.slug} className="items-center justify-center overflow-hidden rounded-[10px]" style={{ width: photo, height: photo, backgroundColor: colors.stage }}>
              {product.imagePath ? (
                <Image source={{ uri: imageKitUrl(product.imagePath, { width: photo * 3 }) }} style={{ width: photo, height: photo }} contentFit="cover" accessible={false} />
              ) : (
                <SymbolView name={categoryIcon(product.icon)} size={photo * 0.34} tintColor={colors.mark} />
              )}
            </View>
          ))}
        </View>
      )}
    </Pressable>
  );
}

function ShopListSkeleton({ width }: { width: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const photo = photoSize(width);
  return (
    <SkeletonGroup label={t("market.shops.loading")} style={{ gap: CARD_GAP }}>
      {Array.from({ length: 4 }, (_, index) => (
        <View key={index} className="rounded-[14px]" style={{ width, padding: PADDING, backgroundColor: colors.marketCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          <View className="flex-row items-center gap-2.5">
            <Skeleton width={46} height={46} radius={23} />
            <View className="flex-1 gap-2">
              <Skeleton height={14} width="70%" />
              <Skeleton height={11} width="50%" />
            </View>
          </View>
          <View className="mt-3 flex-row" style={{ gap: PHOTO_GAP }}>
            {Array.from({ length: PHOTOS }, (_, at) => (
              <Skeleton key={at} width={photo} height={photo} radius={10} />
            ))}
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}
