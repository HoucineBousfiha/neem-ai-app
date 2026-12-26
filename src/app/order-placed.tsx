import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PulseDots } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { successHaptic } from "@/lib/haptics";
import { openLegalPage } from "@/lib/legal";
import { type PlacedOrder, retryOrder, usePlacement } from "@/lib/marketplace/checkout";
import { orderHref } from "@/lib/marketplace/orders";
import { formatMad, formatMoroccanPhone, isMarketLocale, type MarketLocale, telUrl, whatsappUrl } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * After Place order: the wait while the orders are written (in place, rule 6), then the orders, one
 * per shop, with their numbers and a way to reach each shop. Nothing to go back to: the checkout is
 * done (or, if the cart changed meanwhile, the cart shows what).
 */
export default function OrderPlaced() {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const { request } = useLocalSearchParams<{ request?: string }>();
  const placement = usePlacement(request);
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";

  useEffect(() => {
    if (placement.status === "placed") successHaptic();
  }, [placement.status]);

  const toCart = () => router.dismissTo("/cart" as Href);
  const toOrders = () => router.replace("/orders" as Href);
  const keepShopping = () => router.dismissTo("/home");

  if (placement.status === "placing") {
    return (
      <Frame>
        <View className="flex-1 items-center justify-center px-8">
          <Animated.View entering={FadeIn.duration(200)} className="w-full">
            <GlassSurface radius={16} className="items-center px-6 py-9">
              <PulseDots size={8} />
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-5 text-center font-sans-semibold text-[20px] leading-[26px] text-heading">
                {t("market.placed.placingTitle")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
                {t("market.placed.placingBody")}
              </Text>
            </GlassSurface>
          </Animated.View>
        </View>
      </Frame>
    );
  }

  if (placement.status === "too_many_waiting" || placement.status === "phone_blocked") {
    const waiting = placement.status === "too_many_waiting";
    return (
      <Frame>
        <View className="flex-1 justify-center px-6">
          <ErrorState
            reason="error"
            icon={waiting ? { ios: "clock", android: "schedule" } : { ios: "phone", android: "call" }}
            title={t(waiting ? "market.placed.waitingTitle" : "market.placed.blockedTitle")}
            body={t(waiting ? "market.placed.waitingBody" : "market.placed.blockedBody")}
            onRetry={waiting ? toOrders : () => openLegalPage("support")}
            retryLabel={t(waiting ? "market.placed.seeOrders" : "market.placed.contact")}
            onBack={toCart}
            backLabel={t("market.placed.backToCart")}
          />
        </View>
      </Frame>
    );
  }

  if (placement.status === "cart_changed" || placement.status === "failed") {
    const changed = placement.status === "cart_changed";
    return (
      <Frame>
        <View className="flex-1 justify-center px-6">
          <ErrorState
            reason={changed ? "error" : placement.offline ? "offline" : "error"}
            icon={changed ? { ios: "cart.badge.questionmark", android: "remove_shopping_cart" } : undefined}
            title={changed ? t("market.placed.changedTitle") : t("market.placed.failedTitle")}
            body={changed ? t("market.placed.changedBody") : t("market.placed.failedBody")}
            onRetry={changed ? toCart : request ? () => retryOrder(request) : toCart}
            retryLabel={changed ? t("market.placed.backToCart") : undefined}
            onBack={changed ? undefined : toCart}
            backLabel={t("market.placed.backToCart")}
          />
        </View>
      </Frame>
    );
  }

  const { result } = placement;
  const many = result.orders.length > 1;
  return (
    <Frame>
      <ScrollView className="flex-1" contentContainerClassName="px-5" contentContainerStyle={{ paddingTop: insets.top + 40, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View className="items-center">
          <Animated.View
            entering={ZoomIn.springify().damping(14)}
            className="h-[76px] w-[76px] items-center justify-center rounded-full"
            style={{ backgroundColor: colors.brand }}
          >
            <SymbolView name={{ ios: "checkmark", android: "check" }} size={34} weight="bold" tintColor={colors.onBrand} />
          </Animated.View>
          <Animated.Text
            entering={motion.rise(120)}
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-5 text-center font-sans-semibold text-[24px] leading-[31px] text-heading"
          >
            {many ? t("market.placed.titleMany", { count: result.orders.length }) : t("market.placed.titleOne")}
          </Animated.Text>
          <Animated.Text entering={motion.rise(180)} maxFontSizeMultiplier={1.3} className="mt-2 px-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t(many ? "market.placed.bodyMany" : "market.placed.bodyOne", { phone: formatMoroccanPhone(result.phone).replace(/ /g, "\u00A0") })}
          </Animated.Text>
        </View>

        {result.orders.map((order, index) => (
          <Animated.View key={order.number} entering={motion.rise(240 + index * 70)} className="mt-4">
            <OrderCard order={order} locale={locale} />
          </Animated.View>
        ))}

        <Animated.View entering={motion.rise(300 + result.orders.length * 70)} className="mt-4 flex-row items-center justify-between px-2">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
            {t("market.placed.payOnDelivery")}
          </Text>
          <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
            {formatMad(result.grandTotal, locale)}
          </Text>
        </Animated.View>
        {result.orders.some((order) => order.token) && (
          <Text maxFontSizeMultiplier={1.3} className="mt-3 px-2 text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
            {t("market.placed.guestNote")}
          </Text>
        )}
      </ScrollView>
      <View className="px-5 pt-2" style={{ paddingBottom: insets.bottom + 12 }}>
        <PrimaryButton label={t("market.placed.keepShopping")} onPress={keepShopping} />
      </View>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      {children}
    </View>
  );
}

function OrderCard({ order, locale }: { order: PlacedOrder; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const call = order.shop.phone;
  const whatsapp = order.shop.whatsapp;
  return (
    <GlassSurface radius={16} className="p-4">
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t("market.placed.openOrder")}
        onPress={() => router.push(orderHref(order.token ?? order.number))}
        className="flex-row items-start justify-between gap-3"
      >
        <View className="flex-1">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
            {order.shop.name}
          </Text>
          <Text maxFontSizeMultiplier={1.2} selectable className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
            {t("market.placed.orderNumber", { number: order.number })}
            {" · "}
            {t(order.itemCount === 1 ? "market.cart.itemsOne" : "market.cart.itemsMany", { count: order.itemCount })}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
          {formatMad(order.total, locale)}
        </Text>
      </Pressable>
      <View className="mt-3 flex-row items-center gap-2 self-start rounded-full px-3 py-1.5" style={{ backgroundColor: colors.marketBadge }}>
        <SymbolView name={{ ios: "clock", android: "schedule" }} size={12} tintColor={colors.mark} />
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px]" style={{ color: colors.mark }}>
          {t("market.placed.waiting")}
        </Text>
      </View>
      {(call || whatsapp) && (
        <View className="mt-3 flex-row gap-2.5">
          {call && <ContactPill label={t("market.shopPage.call")} icon={{ ios: "phone.fill", android: "call" }} onPress={() => Linking.openURL(telUrl(call))} />}
          {whatsapp && (
            <ContactPill
              label={t("market.shopPage.whatsapp")}
              icon={{ ios: "message.fill", android: "chat" }}
              onPress={() => Linking.openURL(whatsappUrl(whatsapp, t("market.placed.whatsappText", { number: order.number })))}
            />
          )}
        </View>
      )}
    </GlassSurface>
  );
}

function ContactPill({ label, icon, onPress }: { label: string; icon: React.ComponentProps<typeof SymbolView>["name"]; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className={`h-10 flex-1 flex-row items-center justify-center gap-2 rounded-full ${GLASS_LITE}`}>
      {({ pressed }) => (
        <View className="flex-row items-center gap-2" style={{ opacity: pressed ? 0.6 : 1 }}>
          <SymbolView name={icon} size={14} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
