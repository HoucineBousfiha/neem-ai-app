import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { Image } from "@/components/app-image";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { OrderStatusPill } from "@/components/market/order-status";
import { Subpage } from "@/components/menu/subpage";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { imageKitUrl } from "@/lib/imagekit";
import { formatOrderDate, orderHref, type OrderSummary, useOrders } from "@/lib/marketplace/orders";
import { formatMad, isMarketLocale, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

const THUMB = 64;

/** The buyer's orders, newest first, one card each (shop, number, date, status, total). */
export default function Orders() {
  const { t, i18n } = useTranslation();
  const { state, refresh } = useOrders();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";

  return (
    <Subpage title={t("market.orders.title")} backLabel={t("market.product.back")} onRefresh={refresh}>
      {state.status === "loading" ? (
        <SkeletonGroup label={t("market.orders.loading")} className="mt-6 gap-3">
          {[0, 1, 2].map((index) => (
            <GlassSurface key={index} radius={24} elevated={false} className="flex-row gap-3 p-3.5">
              <Skeleton width={THUMB} height={THUMB} radius={16} />
              <View className="flex-1 gap-2 pt-1">
                <Skeleton width="60%" height={14} />
                <Skeleton width="40%" height={12} />
                <Skeleton width={90} height={22} radius={11} />
              </View>
            </GlassSurface>
          ))}
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <View className="mt-6">
          <ErrorState body={t("market.orders.loadFailed")} onRetry={state.retry} />
        </View>
      ) : state.orders.length === 0 ? (
        <GlassSurface radius={26} className="mt-6 items-center px-6 py-8">
          <EmptyIcon />
          <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
            {t("market.orders.emptyTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("market.orders.emptyBody")}
          </Text>
          <View className="mt-5">
            <PrimaryButton compact label={t("market.cart.explore")} onPress={() => router.navigate("/explore")} />
          </View>
        </GlassSurface>
      ) : (
        <View className="mt-6 gap-3">
          {state.orders.map((order) => (
            <OrderCard key={order.number} order={order} locale={locale} />
          ))}
        </View>
      )}
    </Subpage>
  );
}

function EmptyIcon() {
  const colors = useThemeColors();
  return <SymbolView name={{ ios: "bag", android: "shopping_bag" }} size={30} tintColor={colors.mark} />;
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
      <GlassSurface radius={24} className="flex-row gap-3 p-3.5">
        <View
          className="items-center justify-center overflow-hidden rounded-[16px]"
          style={{
            width: THUMB,
            height: THUMB,
            experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.studio} 0%, ${colors.studioDeep} 100%)`,
          }}
        >
          {order.imagePath ? (
            <Image source={{ uri: imageKitUrl(order.imagePath, { width: THUMB * 3 }) }} style={{ width: THUMB, height: THUMB }} contentFit="contain" accessible={false} />
          ) : (
            <SymbolView name={categoryIcon(order.icon)} size={26} weight="light" tintColor={colors.mark} />
          )}
        </View>
        <View className="flex-1">
          <View className="flex-row items-start justify-between gap-2">
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[15px] text-heading">
              {order.shop.name}
            </Text>
            <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[15px] text-heading">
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
