import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Linking, Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { isClosed, OrderStatusPill } from "@/components/market/order-status";
import { ORDER_STEPS, OrderSteps } from "@/components/market/order-steps";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { imageKitUrl } from "@/lib/imagekit";
import type { PlacedCheckout, PlacedOrder } from "@/lib/marketplace/checkout";
import { orderHref, type OrderSummary, useOrders } from "@/lib/marketplace/orders";
import { CONFIRMATION_TIMEOUT_MS, formatMad, formatMoroccanPhone, isMarketLocale, type MarketLocale, telUrl, whatsappUrl } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const THUMB = 56;
const HOURS = CONFIRMATION_TIMEOUT_MS / 3_600_000;
/** Kept in reading order inside Arabic. */
const isolate = (text: string) => `\u2066${text}\u2069`;

/**
 * The orders just placed, one per shop: what happens next as the website's timeline, then each
 * order with its photo and where it stands. Both follow the shops' answers while the page is open.
 */
export function PlacedOrders({ result, onDone }: { result: PlacedCheckout; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  // The photo and the live status come with the buyer's orders, a moment after the page.
  const { state } = useOrders();
  const read = new Map(state.status === "ready" ? state.orders.map((order) => [order.number, order]) : []);

  const { orders } = result;
  const many = orders.length > 1;
  // One timeline for all: as far as the slowest order still on its way.
  const open = orders.map((order) => read.get(order.number)?.status ?? "placed").filter((status) => !isClosed(status));
  const reached = Math.min(...open.map((status) => ORDER_STEPS.findIndex((step) => step === status)));
  const notes: Partial<Record<(typeof ORDER_STEPS)[number], string>> = {
    ...(reached === 0 && { confirmed: t("market.placed.noCall", { hours: HOURS }) }),
    ...(reached < 3 && { delivered: many ? t("market.placed.payMany") : t("market.placed.payOne", { total: isolate(formatMad(result.grandTotal, locale)) }) }),
  };

  return (
    <>
      <ScrollView className="flex-1" contentContainerClassName="px-5" contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={motion.pop()} className="h-14 w-14 items-center justify-center self-start rounded-full" style={{ backgroundColor: colors.brand }}>
          <SymbolView name={{ ios: "checkmark", android: "check" }} size={26} weight="bold" tintColor={colors.onBrand} />
        </Animated.View>
        <Animated.View entering={motion.rise(60)}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-4 text-left font-sans-semibold text-[26px] leading-[33px] text-heading">
            {many ? t("market.placed.titleMany", { count: orders.length }) : t("market.placed.titleOne")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[15px] leading-[22px] text-foreground">
            {t(many ? "market.placed.bodyMany" : "market.placed.bodyOne", { phone: isolate(formatMoroccanPhone(result.phone).replace(/ /g, "\u00A0")) })}
          </Text>
        </Animated.View>

        {open.length > 0 && (
          <Animated.View entering={motion.rise(120)} className="mt-5">
            <GlassSurface radius={16} className="p-4">
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-3.5 text-left font-sans-semibold text-[17px] text-heading">
                {t("market.placed.next")}
              </Text>
              <OrderSteps
                current={ORDER_STEPS[reached]!}
                steps={ORDER_STEPS.map((status, index) => ({ status, done: index <= reached, note: notes[status] }))}
              />
            </GlassSurface>
          </Animated.View>
        )}

        {orders.map((order, index) => (
          <Animated.View key={order.number} entering={motion.rise(180 + index * 60)} className="mt-3.5">
            <OrderCard order={order} read={read.get(order.number)} waiting={state.status === "loading"} locale={locale} />
          </Animated.View>
        ))}

        {many && (
          <Animated.View entering={motion.rise(180 + orders.length * 60)} className="mt-4 flex-row items-center justify-between gap-3 px-1">
            <Text maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[16px] text-heading">
              {t("market.placed.payOnDelivery")}
            </Text>
            <Text maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
              {formatMad(result.grandTotal, locale)}
            </Text>
          </Animated.View>
        )}
        {orders.some((order) => order.token) && (
          <Text maxFontSizeMultiplier={1.3} className="mt-3 px-1 text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
            {t("market.placed.guestNote")}
          </Text>
        )}
      </ScrollView>
      <View className="px-5 pt-2" style={{ paddingBottom: insets.bottom + 12 }}>
        <PrimaryButton label={t("market.placed.keepShopping")} onPress={onDone} />
      </View>
    </>
  );
}

function OrderCard({ order, read, waiting, locale }: { order: PlacedOrder; read: OrderSummary | undefined; waiting: boolean; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { phone, whatsapp } = order.shop;
  const open = () => router.push(orderHref(order.token ?? order.number));
  return (
    <GlassSurface radius={16} className="p-4">
      <Pressable accessibilityRole="button" accessibilityHint={t("market.placed.openOrder")} onPress={open}>
        {({ pressed }) => (
          <View className="flex-row items-center gap-3" style={{ opacity: pressed ? 0.6 : 1 }}>
            {/* Its place is kept while the photo is on its way. */}
            <View className="items-center justify-center overflow-hidden rounded-[10px]" style={{ width: THUMB, height: THUMB, backgroundColor: colors.stage }}>
              {read?.imagePath ? (
                <Image source={{ uri: imageKitUrl(read.imagePath, { width: THUMB * 3 }) }} style={{ width: THUMB, height: THUMB }} contentFit="cover" accessible={false} />
              ) : !waiting ? (
                <SymbolView name={categoryIcon(read?.icon ?? null)} size={24} weight="light" tintColor={colors.mark} />
              ) : null}
            </View>
            <View className="flex-1">
              <View className="flex-row items-start justify-between gap-2">
                <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[16px] text-heading">
                  {order.shop.name}
                </Text>
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                  {formatMad(order.total, locale)}
                </Text>
              </View>
              <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                {t("market.placed.orderNumber", { number: isolate(order.number) })}
                {" · "}
                {t(order.itemCount === 1 ? "market.cart.itemsOne" : "market.cart.itemsMany", { count: order.itemCount })}
              </Text>
            </View>
            <SymbolView
              name={{ ios: "chevron.forward", android: "chevron_right" }}
              size={12}
              weight="semibold"
              tintColor={colors.foregroundMuted}
              style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
            />
          </View>
        )}
      </Pressable>
      <View className="mt-3">
        <OrderStatusPill status={read?.status ?? "placed"} />
      </View>
      <View className="mt-3.5 flex-row gap-2.5">
        <CardAction label={t("market.placed.viewOrder")} onPress={open} />
        {whatsapp ? (
          <CardAction
            label={t("market.shopPage.whatsapp")}
            icon={{ ios: "message.fill", android: "chat" }}
            onPress={() => Linking.openURL(whatsappUrl(whatsapp, t("market.placed.whatsappText", { number: order.number })))}
          />
        ) : phone ? (
          <CardAction label={t("market.shopPage.call")} icon={{ ios: "phone.fill", android: "call" }} onPress={() => Linking.openURL(telUrl(phone))} />
        ) : null}
      </View>
    </GlassSurface>
  );
}

function CardAction({ label, icon, onPress }: { label: string; icon?: SymbolViewProps["name"]; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className={`h-11 flex-1 items-center justify-center rounded-full px-3 ${GLASS_LITE}`}>
      {({ pressed }) => (
        <View className="flex-row items-center gap-2" style={{ opacity: pressed ? 0.6 : 1 }}>
          {icon && <SymbolView name={icon} size={14} tintColor={colors.mark} />}
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
