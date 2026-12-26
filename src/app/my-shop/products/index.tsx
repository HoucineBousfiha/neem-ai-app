import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, StyleSheet, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ListingStatePill, ProductThumb } from "@/components/market/listing-parts";
import { Subpage } from "@/components/menu/subpage";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { dismissListing, type Listing, offerHref, retryListing, useMyProducts } from "@/lib/marketplace/my-products";
import { promoLine } from "@/lib/marketplace/promotions";
import { formatMad, isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * My products (seller listing, PLAN.md 7.2): every product the shop lists with its state (live,
 * paused, sold out, in review, refused), its price and what's left in stock, and "Add a product" pinned
 * at the bottom. A listing being saved shows its wait in place; a failed save, its way to try again.
 */
export default function MyProducts() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { products, reload } = useMyProducts();
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const ready = products.status === "ready" ? products : null;

  return (
    <Subpage
      title={t("market.listing.myProducts")}
      subtitle={ready && ready.listings.length > 0 ? t("market.listing.count", { count: ready.listings.length }) : undefined}
      backLabel={t("market.myShop.back")}
      onRefresh={reload}
      footer={
        ready && ready.shopStatus !== "suspended" ? (
          <PrimaryButton label={t("market.listing.add")} onPress={() => router.push("/my-shop/products/add" as Href)} />
        ) : undefined
      }
    >
      {products.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-7 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={84} radius={22} />
          ))}
        </SkeletonGroup>
      ) : products.status === "error" ? (
        <View className="mt-7">
          <ErrorState title={t("market.listing.loadFailed")} onRetry={() => void reload()} />
        </View>
      ) : (
        <>
          {products.shopStatus !== "approved" && products.shopStatus !== "suspended" && (
            <View className="mt-6 flex-row items-center gap-2.5 px-2">
              <SymbolView name={{ ios: "clock", android: "schedule" }} size={15} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                {t("market.listing.shopPendingNote")}
              </Text>
            </View>
          )}
          {products.listings.length === 0 ? (
            <Empty />
          ) : (
            <GlassSurface radius={16} className="mt-5 overflow-hidden">
              {products.listings.map((listing, i) => (
                <View key={listing.slug}>
                  {i > 0 && <View className="mx-4 bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
                  <ListingRow listing={listing} />
                </View>
              ))}
            </GlassSurface>
          )}
        </>
      )}
    </Subpage>
  );
}

function Empty() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View className="mt-14 items-center px-6">
      <View className="h-20 w-20 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
        <SymbolView name={{ ios: "shippingbox", android: "inventory_2" }} size={34} weight="light" tintColor={colors.mark} />
      </View>
      <Text maxFontSizeMultiplier={1.2} className="mt-5 text-center font-sans-semibold text-[18px] text-heading">
        {t("market.listing.emptyTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("market.listing.emptyBody")}
      </Text>
    </View>
  );
}

function ListingRow({ listing }: { listing: Listing }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const local = listing.slug.startsWith("new:");
  const sync = listing.sync;
  const detail = [
    listing.fromPrice !== null ? (listing.sizes > 1 ? t("market.listing.fromPrice", { price: formatMad(listing.fromPrice, locale) }) : formatMad(listing.fromPrice, locale)) : null,
    t("market.listing.inStock", { count: listing.available }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      disabled={local}
      onPress={() => router.push(offerHref(listing.slug))}
      className="flex-row items-center gap-3.5 px-3.5 py-3 active:opacity-70"
    >
      <ProductThumb imagePath={listing.imagePath} localImage={listing.localImage} icon={listing.icon} size={60} />
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans text-[12px] text-foreground-muted">
          {listing.brand}
        </Text>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans-semibold text-[15px] text-heading">
          {listing.name}
        </Text>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
          {detail}
        </Text>
        {listing.promotion && (
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans-medium text-[13px] text-mark">
            {promoLine(listing.promotion, locale)}
          </Text>
        )}
        <View className="mt-1.5 flex-row items-center gap-2">
          {sync?.status === "sending" ? (
            <>
              <PulseDots color={colors.mark} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-foreground-muted">
                {t("market.listing.saving")}
              </Text>
            </>
          ) : sync?.status === "failed" ? (
            <>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px]" style={{ color: colors.danger }}>
                {sync.offline ? t("market.listing.saveFailedOffline") : t("market.listing.saveFailed")}
              </Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => retryListing(listing.slug)} className="active:opacity-60">
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[12px] text-mark">
                  {t("market.myShop.tryAgain")}
                </Text>
              </Pressable>
            </>
          ) : sync?.status === "exists" ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                dismissListing(listing.slug);
                router.push(offerHref(sync.slug));
              }}
              className="flex-1 active:opacity-60"
            >
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[12px] text-mark">
                {t("market.listing.alreadyInCatalog")}
              </Text>
            </Pressable>
          ) : (
            <ListingStatePill state={listing.state} />
          )}
        </View>
        {listing.state === "rejected" && listing.reviewNote && (
          <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[12px] leading-[17px]" style={{ color: colors.danger }}>
            {listing.reviewNote}
          </Text>
        )}
      </View>
      {!local && (
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right" }}
          size={12}
          weight="semibold"
          tintColor={colors.foregroundSubtle}
          style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
        />
      )}
    </Pressable>
  );
}
