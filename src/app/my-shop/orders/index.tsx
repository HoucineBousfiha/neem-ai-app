import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, StyleSheet, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import { OrderStatusPill } from "@/components/market/order-status";
import { ReturnStatusPill } from "@/components/market/return-details";
import { Subpage } from "@/components/menu/subpage";
import { SegmentedControl } from "@/components/segmented-control";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { shopOrderHref, type ShopOrderSummary, useShopOrders } from "@/lib/marketplace/shop-orders";
import { enableNotifications, useNotificationPermission } from "@/lib/notifications/push";
import { formatMad, hoursToConfirm, isMarketLocale, type MarketLocale, type OrderTab, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** "24 Dec", in the app's language (Western digits in Arabic). */
const shortDate = (iso: string, locale: MarketLocale) =>
  new Date(iso).toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : locale, { day: "numeric", month: "short" });

/**
 * The shop's orders (PLAN.md 7.2, seller orders), in three tabs: new ones to confirm (oldest first,
 * with the time left to confirm), those under way, and finished ones. Each opens the order with the
 * buyer's phone and the next step. Read again each time the page shows.
 */
export default function ShopOrders() {
  const { t, i18n } = useTranslation();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const [tab, setTab] = useState<OrderTab>("new");
  const { state, refresh } = useShopOrders(tab);
  useFocusEffect(
    useCallback(() => {
      void refresh().catch(() => {});
    }, [refresh]),
  );
  const counts = state.status === "ready" ? state.data.counts : null;
  const label = (key: OrderTab, text: string) => (counts && counts[key] > 0 ? t("market.sellerOrders.tabCount", { label: text, count: counts[key] }) : text);

  return (
    <Subpage title={t("market.sellerOrders.title")} backLabel={t("market.myShop.back")} onRefresh={refresh}>
      <NotifyPrompt />
      <View className="mt-5">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: "new", label: label("new", t("market.sellerOrders.tabNew")) },
            { value: "active", label: label("active", t("market.sellerOrders.tabActive")) },
            { value: "done", label: label("done", t("market.sellerOrders.tabDone")) },
          ]}
        />
      </View>
      {state.status === "loading" ? (
        <SkeletonGroup label={t("market.sellerOrders.loading")} className="mt-5 gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={92} radius={22} />
          ))}
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <View className="mt-6">
          <ErrorState body={t("market.sellerOrders.loadFailed")} onRetry={state.retry} />
        </View>
      ) : state.data.orders.length === 0 ? (
        <Empty tab={tab} />
      ) : (
        <GlassSurface radius={24} className="mt-5 overflow-hidden">
          {state.data.orders.map((order, i) => (
            <View key={order.number}>
              {i > 0 && <View className="mx-4 bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
              <OrderRow order={order} locale={locale} />
            </View>
          ))}
        </GlassSurface>
      )}
    </Subpage>
  );
}

/** Until notifications are on, a nudge to turn them on, so new orders aren't missed. */
function NotifyPrompt() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const { permission, openSettings } = useNotificationPermission();
  if (permission === "granted" || permission === "unavailable") return null;
  const denied = permission === "denied";
  const turnOn = () => {
    if (denied) return openSettings();
    void enableNotifications(api).then((allowed) => {
      if (!allowed) {
        alerts.warning({
          id: "order-notifications",
          title: t("market.sellerOrders.notifyTitle"),
          message: t("market.sellerOrders.notifyOffBody"),
          action: { label: t("market.sellerOrders.notifySettings"), onPress: openSettings },
        });
      }
    });
  };
  return (
    <GlassSurface radius={22} className="mt-6 flex-row items-center gap-3 p-3.5">
      <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
        <SymbolView name={{ ios: "bell.badge", android: "notifications_active" }} size={18} tintColor={colors.mark} />
      </View>
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
          {t("market.sellerOrders.notifyTitle")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
          {denied ? t("market.sellerOrders.notifyOffBody") : t("market.sellerOrders.notifyBody")}
        </Text>
      </View>
      <Pressable accessibilityRole="button" hitSlop={6} onPress={turnOn} className={`rounded-full px-3.5 py-2 active:opacity-70 ${GLASS_LITE}`}>
        <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[13px] text-heading">
          {denied ? t("market.sellerOrders.notifySettings") : t("market.sellerOrders.notifyOn")}
        </Text>
      </Pressable>
    </GlassSurface>
  );
}

function Empty({ tab }: { tab: OrderTab }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [title, body] =
    tab === "new"
      ? [t("market.sellerOrders.emptyNew"), t("market.sellerOrders.emptyNewBody")]
      : tab === "active"
        ? [t("market.sellerOrders.emptyActive"), t("market.sellerOrders.emptyActiveBody")]
        : [t("market.sellerOrders.emptyDone"), t("market.sellerOrders.emptyDoneBody")];
  return (
    <GlassSurface radius={26} className="mt-5 items-center px-6 py-8">
      <SymbolView name={{ ios: "bag", android: "shopping_bag" }} size={28} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[21px] leading-[27px] text-heading">
        {title}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
        {body}
      </Text>
    </GlassSurface>
  );
}

function OrderRow({ order, locale }: { order: ShopOrderSummary; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const hours = order.confirmBy ? hoursToConfirm(order.placedAt, new Date()) : null;
  const urgent = hours !== null && hours <= 6;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("market.sellerOrders.orderNumber", { number: order.number })}, ${order.contactName}, ${t(`market.orders.status.${order.status}`)}, ${formatMad(order.total, locale)}`}
      onPress={() => router.push(shopOrderHref(order.number))}
      className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-70"
    >
      <ProductThumb imagePath={order.imagePath} icon={order.icon} size={56} />
      <View className="flex-1">
        <View className="flex-row items-start justify-between gap-2">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[15px] text-heading">
            {order.contactName}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[15px] text-heading">
            {formatMad(order.total, locale)}
          </Text>
        </View>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
          {/* Each part isolated (FSI…PDI), so Arabic keeps the number and the date in order. */}
          {[order.number, pickLocalized(order.city, locale), shortDate(order.placedAt, locale)]
            .map((part) => `\u2068${part}\u2069`)
            .join(" · ")
            .replace(/^/, locale === "ar" ? "\u200F" : "\u200E")}
        </Text>
        <View className="mt-2 flex-row flex-wrap items-center gap-2">
          {hours !== null ? (
            <View className="flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1" style={{ backgroundColor: `${urgent ? colors.alertWarning : colors.alertSuccess}1F` }}>
              <SymbolView name={{ ios: "clock", android: "schedule" }} size={12} tintColor={urgent ? colors.alertWarning : colors.mark} />
              <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[12px]" style={{ color: urgent ? colors.alertWarning : colors.mark }}>
                {hours === 0 ? t("market.sellerOrders.confirmDue") : t("market.sellerOrders.confirmWithin", { hours })}
              </Text>
            </View>
          ) : order.returnStatus ? (
            // A return is what matters now on a delivered order.
            <ReturnStatusPill status={order.returnStatus} />
          ) : (
            <OrderStatusPill status={order.status} />
          )}
        </View>
      </View>
      <SymbolView
        name={{ ios: "chevron.forward", android: "chevron_right" }}
        size={12}
        weight="semibold"
        tintColor={colors.foregroundMuted}
        style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
      />
    </Pressable>
  );
}
