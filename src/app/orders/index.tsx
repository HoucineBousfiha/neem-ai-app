import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { OrderStatusPill } from "@/components/market/order-status";
import { HeaderBack, PageHeader } from "@/components/page/page-header";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TextTabs } from "@/components/text-tabs";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { imageKitUrl } from "@/lib/imagekit";
import { openExplore } from "@/lib/marketplace/explore";
import { BUYER_ORDER_TABS, type BuyerOrderTab, buyerTabOf, formatOrderDate, orderHref, type OrderSummary, useOrders } from "@/lib/marketplace/orders";
import { formatMad, isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

const THUMB = 64;

/**
 * My orders, newest first, one card each. The tabs sort them by where they stand, in place; `?tab=`
 * opens one of them (Profile's shortcuts).
 */
export default function Orders() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { state, refresh } = useOrders();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const link = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<BuyerOrderTab>(() => BUYER_ORDER_TABS.find((value) => value === link) ?? "all");
  const { pull, refreshing, onScroll, refreshControl } = useNeemRefresh(refresh);
  const orders = state.status === "ready" ? state.orders.filter((order) => tab === "all" || buyerTabOf(order.status) === tab) : [];
  const none = state.status === "ready" && state.orders.length === 0;

  return (
    <View className="flex-1 bg-canvas">
      <PageHeader
        title={t("market.profile.myOrders")}
        start={<HeaderBack label={t("market.product.back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/account"))} />}
      />
      <TextTabs value={tab} onChange={setTab} tabs={BUYER_ORDER_TABS.map((value) => ({ value, label: t(`market.orders.tab.${value}`) }))} />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: insets.bottom + 24 }}
      >
        <PullIndicator pull={pull} refreshing={refreshing} center={8} />
        {state.status === "loading" ? (
          <SkeletonGroup label={t("market.orders.loading")} className="gap-2.5">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} height={106} radius={14} />
            ))}
          </SkeletonGroup>
        ) : state.status === "error" ? (
          <ErrorState body={t("market.orders.loadFailed")} onRetry={state.retry} />
        ) : orders.length === 0 ? (
          <View className="items-center px-6 pt-16">
            <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[18px] leading-[24px] text-heading">
              {none ? t("market.orders.emptyTitle") : t("market.orders.tabEmpty")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mb-5 mt-1.5 text-center font-sans text-[15px] leading-[21px] text-foreground-muted">
              {none ? t("market.orders.emptyBody") : t("market.orders.tabEmptyBody")}
            </Text>
            {none && (
              <View>
                <PrimaryButton compact label={t("market.cart.explore")} onPress={() => openExplore()} />
              </View>
            )}
          </View>
        ) : (
          <View className="gap-2.5">
            {orders.map((order) => (
              <OrderCard key={order.number} order={order} locale={locale} />
            ))}
          </View>
        )}
      </Animated.ScrollView>
    </View>
  );
}

function OrderCard({ order, locale }: { order: OrderSummary; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${order.shop.name}, ${t("market.placed.orderNumber", { number: order.number })}, ${t(`market.orders.status.${order.status}`)}, ${formatMad(order.total, locale)}`}
      onPress={() => router.push(orderHref(order.ref))}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
      <GlassSurface radius={14} className="flex-row gap-3 p-3.5">
        <View
          className="items-center justify-center overflow-hidden rounded-[10px]"
          style={{
            width: THUMB,
            height: THUMB,
            backgroundColor: colors.stage,
          }}
        >
          {order.imagePath ? (
            <Image source={{ uri: imageKitUrl(order.imagePath, { width: THUMB * 3 }) }} style={{ width: THUMB, height: THUMB }} contentFit="cover" accessible={false} />
          ) : (
            <SymbolView name={categoryIcon(order.icon)} size={26} weight="light" tintColor={colors.mark} />
          )}
        </View>
        <View className="flex-1">
          <View className="flex-row items-start justify-between gap-2">
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[15px] text-heading">
              {order.shop.name}
            </Text>
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
              {formatMad(order.total, locale)}
            </Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
            {/* Each part isolated (FSI…PDI), so Arabic keeps the date's digits and words in order. */}
            {[
              order.number,
              formatOrderDate(order.placedAt, locale),
              t(order.itemCount === 1 ? "market.cart.itemsOne" : "market.cart.itemsMany", { count: order.itemCount }),
            ]
              .map((part) => `\u2068${part}\u2069`)
              .join(" · ")
              .replace(/^/, locale === "ar" ? "\u200F" : "\u200E")}
          </Text>
          <View className="mt-2">
            <OrderStatusPill status={order.status} />
          </View>
        </View>
      </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}
