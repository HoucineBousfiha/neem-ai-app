import { type Href, router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/market/listing-parts";
import { isClosed, OrderStatusPill, STATUS_ICONS } from "@/components/market/order-status";
import { ReturnDetails } from "@/components/market/return-details";
import { Subpage } from "@/components/menu/subpage";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { moveShopOrder, moveShopReturn, type ShopOrderDetail, useShopOrder } from "@/lib/marketplace/shop-orders";
import {
  formatMad,
  formatMoroccanPhone,
  hoursToConfirm,
  isMarketLocale,
  isShopDeclineReason,
  type MarketLocale,
  type OrderStatus,
  pickLocalized,
  SHOP_ANSWER_MS,
  telUrl,
  whatsappUrl,
} from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** "23 Dec, 14:05", in the app's language (Western digits in Arabic). */
const formatWhen = (iso: string, locale: MarketLocale) =>
  new Date(iso).toLocaleString(locale === "ar" ? "ar-u-nu-latn" : locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * One of the shop's orders (PLAN.md 7.2, seller orders): where it is and what to do next, the
 * buyer with Call and WhatsApp (the shop confirms after calling), the delivery address, what was
 * ordered and what to collect at the door, and its history. The next step is pinned at the bottom:
 * confirm, ship, deliver; a quieter way out (turn down, cancel, refused at the door) under it.
 */
export default function ShopOrderScreen() {
  const { t, i18n } = useTranslation();
  const { number } = useLocalSearchParams<{ number?: string }>();
  const { state, refresh } = useShopOrder(number);
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";

  if (state.status !== "ready") {
    return (
      <Subpage title={t("market.sellerOrders.title")} backLabel={t("market.product.back")}>
        {state.status === "loading" ? (
          <SkeletonGroup label={t("market.sellerOrders.loading")} className="mt-6 gap-3">
            <Skeleton height={150} radius={24} />
            <Skeleton height={170} radius={24} />
            <Skeleton height={140} radius={24} />
          </SkeletonGroup>
        ) : (
          <View className="mt-6">
            <ErrorState
              reason={state.notFound ? "notFound" : "auto"}
              title={state.notFound ? t("market.sellerOrders.notFoundTitle") : undefined}
              body={state.notFound ? t("market.sellerOrders.notFoundBody") : t("market.sellerOrders.loadFailed")}
              onRetry={state.notFound ? undefined : state.retry}
            />
          </View>
        )}
      </Subpage>
    );
  }

  const order = state.data;
  return (
    <Subpage
      title={t("market.sellerOrders.orderNumber", { number: order.number })}
      subtitle={formatWhen(order.placedAt, locale)}
      backLabel={t("market.product.back")}
      onRefresh={refresh}
      footer={
        order.actions.primary || order.actions.secondary ? (
          <Actions order={order} locale={locale} />
        ) : order.return?.canAnswer || order.return?.canRefund ? (
          <ReturnActions order={order} />
        ) : undefined
      }
    >
      <StatusCard order={order} locale={locale} />
      {order.return && <ReturnCard order={order} locale={locale} />}
      <BuyerCard order={order} locale={locale} />
      <ItemsCard order={order} locale={locale} />
      <HistoryCard order={order} locale={locale} />
    </Subpage>
  );
}

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View className="mt-5">
      {title && (
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mb-2.5 px-1 text-left font-sans-semibold text-[18px] text-heading">
          {title}
        </Text>
      )}
      <GlassSurface radius={16} className="p-4">
        {children}
      </GlassSurface>
    </View>
  );
}

function StatusCard({ order, locale }: { order: ShopOrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const hours = order.confirmBy ? hoursToConfirm(order.placedAt, new Date()) : null;
  const urgent = hours !== null && hours <= 6;
  const closedKey = isClosed(order.status) ? closedReasonKey(order.cancelReason) : null;
  const closedBy = closedKey ? t(closedKey) : null;
  return (
    <Card>
      <View className="flex-row flex-wrap items-center gap-2">
        <OrderStatusPill status={order.status} />
        {hours !== null && (
          <View className="flex-row items-center gap-1.5 rounded-full px-2.5 py-1" style={{ backgroundColor: `${urgent ? colors.alertWarning : colors.alertSuccess}1F` }}>
            <SymbolView name={{ ios: "clock", android: "schedule" }} size={12} tintColor={urgent ? colors.alertWarning : colors.mark} />
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px]" style={{ color: urgent ? colors.alertWarning : colors.mark }}>
              {hours === 0 ? t("market.sellerOrders.confirmDue") : t("market.sellerOrders.confirmWithin", { hours })}
            </Text>
          </View>
        )}
      </View>
      <Text maxFontSizeMultiplier={1.3} className="mt-2.5 text-left font-sans text-[15px] leading-[22px] text-foreground">
        {t(`market.sellerOrders.explain.${order.status}`, { total: formatMad(order.total, locale) })}
      </Text>
      {closedBy && (
        <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
          {closedBy}
        </Text>
      )}
    </Card>
  );
}

/** The buyer's return: what and why, what it means for the shop now, and the deadline to answer. */
function ReturnCard({ order, locale }: { order: ShopOrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const info = order.return!;
  const answerBy = new Date(new Date(info.requestedAt).getTime() + SHOP_ANSWER_MS).toISOString();
  return (
    <Card title={t("market.returns.shopTitle")}>
      <ReturnDetails
        info={info}
        explain={t(`market.returns.shopExplain.${info.status}`)}
        items={order.items}
        shopNoteLabel={t("market.returns.yourAnswer")}
        detailsLabel={t("market.returns.buyerSays")}
      />
      {info.canAnswer && (
        <View className="mt-3 flex-row items-center gap-1.5">
          <SymbolView name={{ ios: "clock", android: "schedule" }} size={12} tintColor={colors.alertWarning} />
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px]" style={{ color: colors.alertWarning }}>
            {t("market.returns.answerBy", { date: formatWhen(answerBy, locale) })}
          </Text>
        </View>
      )}
    </Card>
  );
}

/** Pinned under a delivered order with a return: accept or refuse it, or record the refund owed. */
function ReturnActions({ order }: { order: ShopOrderDetail }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const info = order.return!;
  if (info.canRefund) {
    const refund = () =>
      Alert.alert(t("market.returns.refundTitle"), t("market.returns.refundBody"), [
        { text: t("market.returns.notYet"), style: "cancel" },
        { text: t("market.returns.refundConfirm"), onPress: () => moveShopReturn(api, order.number, "refunded") },
      ]);
    return <PrimaryButton label={t("market.returns.refund")} onPress={refund} />;
  }
  return (
    <View className="gap-1">
      <PrimaryButton label={t("market.returns.accept")} onPress={() => moveShopReturn(api, order.number, "accepted")} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: "/my-shop/orders/refuse-return", params: { number: order.number } } as unknown as Href)}
        className="h-11 items-center justify-center active:opacity-60"
      >
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px]" style={{ color: colors.alertError }}>
          {t("market.returns.refuse")}
        </Text>
      </Pressable>
    </View>
  );
}

/** Why a closed order closed: the buyer, the 48-hour limit, or the shop's reason. */
function closedReasonKey(reason: string | null) {
  if (reason === "buyer") return "market.sellerOrders.closed.buyer" as const;
  if (reason === "timeout") return "market.sellerOrders.closed.timeout" as const;
  if (isShopDeclineReason(reason)) return `market.sellerOrders.reason.${reason}` as const;
  return null;
}

/** The label of each move's button. */
const ACTION_LABEL = {
  confirmed: "market.sellerOrders.action.confirmed",
  rejected: "market.sellerOrders.action.rejected",
  shipped: "market.sellerOrders.action.shipped",
  cancelled: "market.sellerOrders.action.cancelled",
  delivered: "market.sellerOrders.action.delivered",
  returned: "market.sellerOrders.action.returned",
} as const satisfies Partial<Record<OrderStatus, string>>;
const actionLabel = (to: OrderStatus) => ACTION_LABEL[to as keyof typeof ACTION_LABEL];

function BuyerCard({ order, locale }: { order: ShopOrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const line = (icon: SymbolViewProps["name"], text: string, muted = false) => (
    <View className="flex-row items-start gap-2.5">
      <SymbolView name={icon} size={15} tintColor={colors.mark} style={{ marginTop: 2 }} />
      <Text selectable maxFontSizeMultiplier={1.3} className={`flex-1 text-left font-sans text-[15px] leading-[21px] ${muted ? "text-foreground-muted" : "text-foreground"}`}>
        {text}
      </Text>
    </View>
  );
  return (
    <Card title={t("market.sellerOrders.buyer")}>
      <Text selectable maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] text-heading">
        {order.contactName}
      </Text>
      <Text selectable maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[15px] text-foreground-muted" style={{ writingDirection: "ltr" }}>
        {formatMoroccanPhone(order.phone)}
      </Text>
      {order.callFirst && (order.status === "placed" || order.status === "confirmed") && (
        <View className="mt-3.5 flex-row items-start gap-2.5 rounded-xl p-3" style={{ backgroundColor: `${colors.alertWarning}1F` }}>
          <SymbolView name={{ ios: "exclamationmark.triangle.fill", android: "warning" }} size={15} tintColor={colors.alertWarning} style={{ marginTop: 2 }} />
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
              {t("market.sellerOrders.callFirstTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground">
              {t("market.sellerOrders.callFirstBody")}
            </Text>
          </View>
        </View>
      )}
      <View className="mt-3.5 flex-row gap-2.5">
        <ContactPill label={t("market.sellerOrders.call")} icon={{ ios: "phone.fill", android: "call" }} onPress={() => void Linking.openURL(telUrl(order.phone))} />
        <ContactPill
          label={t("market.sellerOrders.whatsapp")}
          icon={{ ios: "message.fill", android: "chat" }}
          onPress={() => void Linking.openURL(whatsappUrl(order.phone, t("market.sellerOrders.whatsappText", { number: order.number })))}
        />
      </View>
      <View className="my-3.5 bg-border" style={{ height: StyleSheet.hairlineWidth }} />
      <View className="gap-2.5">
        {line({ ios: "mappin.and.ellipse", android: "location_on" }, `${order.address}, ${pickLocalized(order.city, locale)}`)}
        {order.note && line({ ios: "text.bubble", android: "chat_bubble" }, `${t("market.sellerOrders.buyerNote")}: ${order.note}`, true)}
      </View>
    </Card>
  );
}

function ContactPill({ label, icon, onPress }: { label: string; icon: SymbolViewProps["name"]; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className={`h-10 flex-1 flex-row items-center justify-center rounded-full ${GLASS_LITE}`}>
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

function ItemsCard({ order, locale }: { order: ShopOrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const row = (label: string, value: string, strong = false) => (
    <View className="flex-row items-center justify-between">
      <Text maxFontSizeMultiplier={1.2} className={`text-left text-[15px] ${strong ? "font-sans-semibold text-heading" : "font-sans text-foreground-muted"}`}>
        {label}
      </Text>
      <Text maxFontSizeMultiplier={1.2} className={`text-left text-[15px] ${strong ? "font-sans-semibold text-heading" : "font-sans-medium text-foreground"}`}>
        {value}
      </Text>
    </View>
  );
  return (
    <Card title={t("market.sellerOrders.itemsTitle")}>
      {order.items.map((item, index) => (
        <View key={`${item.name}-${item.variant}-${index}`}>
          {index > 0 && <View className="my-3 bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
          <View className="flex-row items-center gap-3">
            <ProductThumb imagePath={item.imagePath} icon={item.icon} size={52} />
            <View className="flex-1">
              <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                {item.name}
              </Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                {item.brand} · {item.variant} · {t("market.orders.quantity", { count: item.quantity })}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
              {formatMad(item.unitPrice * item.quantity, locale)}
            </Text>
          </View>
        </View>
      ))}
      <View className="my-3.5 bg-border" style={{ height: StyleSheet.hairlineWidth }} />
      <View className="gap-2">
        {row(t("market.cart.subtotal"), formatMad(order.subtotal, locale))}
        {row(t("market.cart.delivery"), order.deliveryFee === 0 ? t("market.product.deliveryFreeShort") : formatMad(order.deliveryFee, locale))}
        {row(isClosed(order.status) || order.status === "delivered" ? t("market.sellerOrders.total") : t("market.sellerOrders.toCollect"), formatMad(order.total, locale), true)}
      </View>
    </Card>
  );
}

/** Every step the order went through, who made it and when, with a decline's note. */
function HistoryCard({ order, locale }: { order: ShopOrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Card title={t("market.sellerOrders.history")}>
      <View className="gap-3">
        {[...order.events].reverse().map((event, index) => (
          <View key={`${event.status}-${event.at}-${index}`} className="flex-row items-start gap-3">
            <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
              <SymbolView name={STATUS_ICONS[event.status]} size={13} tintColor={colors.mark} />
            </View>
            <View className="flex-1" style={{ paddingTop: 3 }}>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] text-heading">
                {t("market.sellerOrders.by", { step: t(`market.sellerOrders.step.${event.status}`), actor: t(`market.sellerOrders.actor.${event.actor}`) })}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
                {formatWhen(event.at, locale)}
              </Text>
              {event.note && (
                <Text selectable maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
                  {event.note}
                </Text>
              )}
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** The next step (filled) and the way out (quiet, under it). */
function Actions({ order, locale }: { order: ShopOrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const { primary, secondary } = order.actions;

  const run = (to: OrderStatus) => {
    if (to === "rejected" || to === "cancelled") {
      router.push({ pathname: "/my-shop/orders/decline", params: { number: order.number, to } } as unknown as Href);
      return;
    }
    if (to === "delivered") {
      Alert.alert(t("market.sellerOrders.deliveredTitle"), t("market.sellerOrders.deliveredBody", { total: formatMad(order.total, locale) }), [
        { text: t("market.sellerOrders.notYet"), style: "cancel" },
        { text: t("market.sellerOrders.deliveredConfirm"), onPress: () => moveShopOrder(api, order.number, "delivered") },
      ]);
      return;
    }
    if (to === "returned") {
      Alert.alert(t("market.sellerOrders.returnedTitle"), t("market.sellerOrders.returnedBody"), [
        { text: t("market.sellerOrders.notYet"), style: "cancel" },
        { text: t("market.sellerOrders.returnedConfirm"), style: "destructive", onPress: () => moveShopOrder(api, order.number, "returned") },
      ]);
      return;
    }
    moveShopOrder(api, order.number, to);
  };

  return (
    <View className="gap-1">
      {primary && <PrimaryButton label={t(actionLabel(primary))} onPress={() => run(primary)} />}
      {secondary && (
        <Pressable accessibilityRole="button" onPress={() => run(secondary)} className="h-11 items-center justify-center active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px]" style={{ color: colors.alertError }}>
            {t(actionLabel(secondary))}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
