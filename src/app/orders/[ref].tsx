import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Alert, I18nManager, Linking, Pressable, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { isClosed, OrderStatusPill, STATUS_ICONS } from "@/components/market/order-status";
import { ReturnDetails } from "@/components/market/return-details";
import { Stars } from "@/components/market/stars";
import { Subpage } from "@/components/menu/subpage";
import { ReadyCard } from "@/components/routine/ready-card";
import { SecondaryButton } from "@/components/simulation-flow/parts";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { imageKitUrl } from "@/lib/imagekit";
import { productHref, shopHref, shopInitials } from "@/lib/marketplace/catalog";
import { useMessageShop } from "@/lib/marketplace/message-shop";
import { cancelOrderSoon, disputeReturnSoon, formatOrderDate, type OrderDetail, returnOrderHref, useOrder } from "@/lib/marketplace/orders";
import { reviewOrderHref } from "@/lib/marketplace/reviews";
import { useReadyForRoutine } from "@/lib/routine-ready";
import {
  formatMad,
  formatMoroccanPhone,
  isMarketLocale,
  type MarketLocale,
  type OrderStatus,
  pickLocalized,
  SHOP_ANSWER_MS,
  telUrl,
  TIMEOUT_REASON,
  whatsappUrl,
} from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const THUMB = 56;
const STEPS: OrderStatus[] = ["placed", "confirmed", "shipped", "delivered"];

/**
 * One order (PLAN.md 7.2): where it is (a timeline from placed to delivered), the shop with Call and
 * WhatsApp, what was ordered, where it goes and what to pay at the door. Cancel while the shop hasn't
 * shipped it; once delivered, review it and ask for a return within 7 days. Opened by number (a member's order) or by the private token (a guest's).
 */
export default function OrderScreen() {
  const { t, i18n } = useTranslation();
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const { state, refresh } = useOrder(ref);
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  // A member's delivered order: its products can start their routine today (PLAN.md 7.15).
  const mine = state.status === "ready" && state.data.status === "delivered" && state.data.ref === state.data.number;
  const ready = useReadyForRoutine(mine);

  if (state.status !== "ready") {
    return (
      <Subpage title={t("market.orders.orderTitle")} backLabel={t("market.product.back")}>
        {state.status === "loading" ? (
          <SkeletonGroup label={t("market.orders.loading")} className="mt-6 gap-3">
            <Skeleton height={180} radius={24} />
            <Skeleton height={90} radius={24} />
            <Skeleton height={140} radius={24} />
          </SkeletonGroup>
        ) : (
          <View className="mt-6">
            <ErrorState
              reason={state.notFound ? "notFound" : "auto"}
              title={state.notFound ? t("market.orders.notFoundTitle") : undefined}
              body={state.notFound ? t("market.orders.notFoundBody") : t("market.orders.loadFailed")}
              onRetry={state.notFound ? undefined : state.retry}
            />
          </View>
        )}
      </Subpage>
    );
  }

  const order = state.data;
  const delivered = mine ? ready.products.filter((product) => product.orderNumber === order.number) : [];
  return (
    <Subpage
      title={t("market.orders.orderNumber", { number: order.number })}
      subtitle={t("market.orders.placedOn", { date: formatOrderDate(order.placedAt, locale) })}
      backLabel={t("market.product.back")}
      onRefresh={refresh}
    >
      <StatusCard order={order} locale={locale} />
      {delivered.length > 0 && (
        <View className="mt-5">
          <ReadyCard products={delivered} />
        </View>
      )}
      {(order.canReview || order.shopRating !== null) && <ReviewCard order={order} quiet={delivered.length > 0} />}
      {(order.reviewBlocked || order.ownShop) && <CantReview ownShop={order.ownShop} />}
      {(order.canReturn || order.return) && <ReturnCard order={order} locale={locale} />}
      <ShopCard order={order} />
      <ItemsCard order={order} locale={locale} />
      <DeliveryCard order={order} locale={locale} />
      {order.canCancel && <CancelButton order={order} />}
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

/** Where the order is, in words, then the steps it has been through. */
function StatusCard({ order, locale }: { order: OrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const closed = isClosed(order.status);
  const times: Record<OrderStatus, string | null> = {
    placed: order.times.placed,
    confirmed: order.times.confirmed,
    shipped: order.times.shipped,
    delivered: order.times.delivered,
    cancelled: order.times.closed,
    rejected: order.times.closed,
    returned: order.times.closed,
  };
  // The usual steps up to where it is; a closed order ends on how it closed.
  const reached = STEPS.filter((step) => times[step] !== null);
  const steps: { status: OrderStatus; done: boolean }[] = closed
    ? [...reached.map((status) => ({ status, done: true })), { status: order.status, done: true }]
    : STEPS.map((status) => ({ status, done: times[status] !== null }));
  const current = closed ? order.status : (steps.filter((step) => step.done).at(-1)?.status ?? "placed");

  return (
    <Card>
      <OrderStatusPill status={order.status} />
      <Text maxFontSizeMultiplier={1.3} className="mt-2.5 text-left font-sans text-[15px] leading-[22px] text-foreground">
        {order.status === "cancelled" && order.cancelReason === TIMEOUT_REASON
          ? t("market.orders.explainTimeout")
          : t(`market.orders.explain.${order.status}`, {
              phone: formatMoroccanPhone(order.phone).replace(/ /g, "\u00A0"),
              total: formatMad(order.total, locale),
            })}
      </Text>
      <View className="mt-4">
        {steps.map((step, index) => {
          const last = index === steps.length - 1;
          const terminal = closed && last;
          const tint = terminal ? colors.danger : step.done ? colors.mark : colors.foregroundMuted;
          const time = times[step.status];
          return (
            <View key={step.status} className="flex-row gap-3">
              <View className="items-center" style={{ width: 28 }}>
                <View
                  className="h-7 w-7 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: step.done && !terminal ? colors.marketBadge : "transparent",
                    borderWidth: step.done && !terminal ? 0 : 1.5,
                    borderColor: terminal ? colors.danger : colors.searchFieldEdge,
                  }}
                >
                  <SymbolView name={STATUS_ICONS[step.status]} size={13} tintColor={tint} />
                </View>
                {!last && (
                  <View className="my-1 w-[2px] flex-1 rounded-full" style={{ minHeight: 14, backgroundColor: steps[index + 1]?.done ? colors.mark : colors.searchFieldEdge }} />
                )}
              </View>
              <View className={`flex-1 ${last ? "" : "pb-3"}`} style={{ paddingTop: 4 }}>
                <Text
                  maxFontSizeMultiplier={1.2}
                  className={`text-left text-[15px] ${step.status === current ? "font-sans-semibold" : "font-sans"}`}
                  style={{ color: step.done ? (terminal ? colors.danger : colors.heading) : colors.foregroundMuted }}
                >
                  {t(`market.orders.step.${step.status}`)}
                </Text>
                {time && (
                  <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
                    {formatOrderDate(time, locale)}
                  </Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

/** Delivered: ask for a review, or show the one given (editable while the window is open). */
function ReviewCard({ order, quiet }: { order: OrderDetail; /** Another card has the main button. */ quiet: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const open = () => router.push(reviewOrderHref(order.ref));
  if (order.shopRating === null) {
    return (
      <Card>
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
            <SymbolView name={{ ios: "star.fill", android: "star" }} size={18} tintColor={colors.plusHoney} />
          </View>
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
              {t("market.reviews.ask")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t("market.reviews.cardHint")}
            </Text>
          </View>
        </View>
        <View className="mt-3.5">
          {quiet ? <SecondaryButton label={t("market.reviews.rate")} onPress={open} /> : <PrimaryButton label={t("market.reviews.rate")} onPress={open} />}
        </View>
      </Card>
    );
  }
  const reviewed = order.items.filter((item) => item.review);
  const line = (key: string, label: string, rating: number) => (
    <View key={key} className="flex-row items-center justify-between gap-3">
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[15px] text-foreground">
        {label}
      </Text>
      <Stars value={rating} size={14} label={t("market.reviews.starsOf", { count: rating })} />
    </View>
  );
  return (
    <Card title={t("market.reviews.cardTitle")}>
      <View className="gap-2.5">
        {reviewed.map((item) => line(item.id, item.name, item.review!.rating))}
        {line("shop", order.shop.name, order.shopRating)}
      </View>
      {order.canReview && (
        <Pressable accessibilityRole="button" onPress={open} className={`mt-3.5 h-10 flex-row items-center justify-center rounded-full ${GLASS_LITE}`}>
          {({ pressed }) => (
            <View className="flex-row items-center gap-2" style={{ opacity: pressed ? 0.6 : 1 }}>
              <SymbolView name={{ ios: "pencil", android: "edit" }} size={14} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
                {t("market.reviews.edit")}
              </Text>
            </View>
          )}
        </Pressable>
      )}
    </Card>
  );
}

/** In place of asking for a review, for someone Neem stopped from writing them, or on the shop's own team. */
function CantReview({ ownShop }: { ownShop: boolean }) {
  const { t } = useTranslation();
  return (
    <Card>
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
        {t(ownShop ? "market.reviews.ownShopTitle" : "market.reviews.blockedTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {t(ownShop ? "market.reviews.ownShopBody" : "market.reviews.blockedBody")}
      </Text>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push("/report-problem")} className="mt-2.5 self-start active:opacity-60">
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[14px] text-mark">
          {t("market.reviews.blockedMistake")}
        </Text>
      </Pressable>
    </Card>
  );
}

/** Delivered: ask for a return within the window, or follow the one asked for (and take it to Neem). */
function ReturnCard({ order, locale }: { order: OrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const info = order.return;

  if (!info) {
    return (
      <Card>
        <View className="flex-row items-start gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketBadge }}>
            <SymbolView name={{ ios: "arrow.uturn.backward", android: "undo" }} size={18} tintColor={colors.mark} />
          </View>
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
              {t("market.returns.askTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
              {t("market.returns.askHint", { date: order.returnUntil ? formatOrderDate(order.returnUntil, locale) : "" })}
            </Text>
          </View>
        </View>
        <GlassAction label={t("market.returns.ask")} icon={{ ios: "arrow.uturn.backward", android: "undo" }} onPress={() => router.push(returnOrderHref(order.ref))} />
      </Card>
    );
  }

  const dispute = () =>
    Alert.alert(t("market.returns.disputeTitle"), t("market.returns.disputeBody", { shop: order.shop.name }), [
      { text: t("market.returns.keep"), style: "cancel" },
      {
        text: t("market.returns.disputeConfirm"),
        onPress: () => {
          selectionHaptic();
          const id = `return:${order.number}`;
          alerts.success({ id, title: t("market.returns.disputed"), message: t("market.returns.disputedBody") });
          disputeReturnSoon(api, order, (notAllowed) =>
            alerts.error({ id, title: t("market.returns.disputeFailed"), message: notAllowed ? t("market.returns.disputeNotAllowed") : t("market.returns.failed") }),
          );
        },
      },
    ]);
  // Asked for and still unanswered: from when Neem can be asked instead.
  const disputeFrom = new Date(new Date(info.requestedAt).getTime() + SHOP_ANSWER_MS).toISOString();
  return (
    <Card title={t("market.returns.cardTitle")}>
      <ReturnDetails info={info} explain={t(`market.returns.buyerExplain.${info.status}`, { shop: order.shop.name })} items={order.items} shopNoteLabel={t("market.returns.shopNote", { shop: order.shop.name })} />
      {info.status === "requested" && !order.canDispute && (
        <Text maxFontSizeMultiplier={1.3} className="mt-3 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
          {t("market.returns.disputeWait", { shop: order.shop.name, date: formatOrderDate(disputeFrom, locale) })}
        </Text>
      )}
      {order.canDispute && <GlassAction label={t("market.returns.dispute")} icon={{ ios: "scale.3d", android: "gavel" }} onPress={dispute} />}
    </Card>
  );
}

/** A secondary action at the bottom of a card (glass, so the forest call to action keeps its weight). */
function GlassAction({ label, icon, onPress }: { label: string; icon: SymbolViewProps["name"]; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className={`mt-3.5 h-11 flex-row items-center justify-center rounded-full ${GLASS_LITE}`}>
      {({ pressed }) => (
        <View className="flex-row items-center gap-2" style={{ opacity: pressed ? 0.6 : 1 }}>
          <SymbolView name={icon} size={15} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function ShopCard({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const AVATAR = 40;
  const message = useMessageShop(order.shop);
  // A guest's order opens by its private token: the shop is reached by phone.
  const canMessage = message !== null && order.ref === order.number;
  return (
    <Card>
      <Pressable accessibilityRole="link" onPress={() => router.push(shopHref(order.shop.slug))} className="flex-row items-center gap-3">
        {({ pressed }) => (
          <>
            {order.shop.logoPath ? (
              <Image
                source={{ uri: imageKitUrl(order.shop.logoPath, { width: AVATAR * 3 }) }}
                style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, opacity: pressed ? 0.6 : 1 }}
                contentFit="cover"
                accessible={false}
              />
            ) : (
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: AVATAR,
                  height: AVATAR,
                  opacity: pressed ? 0.6 : 1,
                  backgroundColor: colors.brand,
                }}
              >
                <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[15px] text-on-brand">
                  {shopInitials(order.shop.name)}
                </Text>
              </View>
            )}
            <View className="flex-1" style={{ opacity: pressed ? 0.6 : 1 }}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
                {order.shop.name}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                {t("market.orders.shopHint")}
              </Text>
            </View>
            <SymbolView
              name={{ ios: "chevron.forward", android: "chevron_right" }}
              size={12}
              weight="semibold"
              tintColor={colors.foregroundMuted}
              style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
            />
          </>
        )}
      </Pressable>
      {(canMessage || order.shop.phone || order.shop.whatsapp) && (
        <View className="mt-3.5 flex-row gap-2">
          {canMessage && (
            <ContactPill label={t("market.chat.message")} icon={{ ios: "bubble.left.fill", android: "chat_bubble" }} onPress={() => message({ kind: "order", number: order.number })} />
          )}
          {order.shop.phone && (
            <ContactPill label={t("market.shopPage.call")} icon={{ ios: "phone.fill", android: "call" }} onPress={() => Linking.openURL(telUrl(order.shop.phone!))} />
          )}
          {order.shop.whatsapp && (
            <ContactPill
              label={t("market.shopPage.whatsapp")}
              icon={{ ios: "message.fill", android: "chat" }}
              onPress={() => Linking.openURL(whatsappUrl(order.shop.whatsapp!, t("market.placed.whatsappText", { number: order.number })))}
            />
          )}
        </View>
      )}
    </Card>
  );
}

function ContactPill({ label, icon, onPress }: { label: string; icon: SymbolViewProps["name"]; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className={`h-10 flex-1 flex-row items-center justify-center rounded-full ${GLASS_LITE}`}>
      {({ pressed }) => (
        <View className="shrink flex-row items-center gap-1.5 px-1.5" style={{ opacity: pressed ? 0.6 : 1 }}>
          <SymbolView name={icon} size={14} tintColor={colors.mark} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[14px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function ItemsCard({ order, locale }: { order: OrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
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
    <Card title={t("market.orders.items")}>
      {order.items.map((item, index) => (
        <View key={`${item.name}-${item.variant}-${index}`}>
          {index > 0 && <View className="my-3 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />}
          <Pressable
            accessibilityRole={item.productSlug ? "link" : undefined}
            disabled={!item.productSlug}
            onPress={() => item.productSlug && router.push(productHref(item.productSlug))}
            className="flex-row items-center gap-3"
          >
            <View
              className="items-center justify-center overflow-hidden rounded-[14px]"
              style={{
                width: THUMB,
                height: THUMB,
                experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.stage} 0%, ${colors.stageDeep} 100%)`,
              }}
            >
              {item.imagePath ? (
                <Image source={{ uri: imageKitUrl(item.imagePath, { width: THUMB * 3 }) }} style={{ width: THUMB, height: THUMB }} contentFit="contain" accessible={false} />
              ) : (
                <SymbolView name={categoryIcon(item.icon)} size={22} weight="light" tintColor={colors.mark} />
              )}
            </View>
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
          </Pressable>
        </View>
      ))}
      <View className="my-3.5 h-px" style={{ backgroundColor: colors.searchFieldEdge }} />
      <View className="gap-2">
        {row(t("market.cart.subtotal"), formatMad(order.subtotal, locale))}
        {row(t("market.cart.delivery"), order.deliveryFee === 0 ? t("market.product.deliveryFreeShort") : formatMad(order.deliveryFee, locale))}
        {row(isClosed(order.status) ? t("market.cart.total") : t("market.placed.payOnDelivery"), formatMad(order.total, locale), true)}
      </View>
    </Card>
  );
}

function DeliveryCard({ order, locale }: { order: OrderDetail; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const line = (icon: SymbolViewProps["name"], text: string) => (
    <View className="flex-row items-start gap-2.5">
      <SymbolView name={icon} size={15} tintColor={colors.mark} style={{ marginTop: 2 }} />
      <Text selectable maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[15px] leading-[21px] text-foreground">
        {text}
      </Text>
    </View>
  );
  return (
    <Card title={t("market.checkout.delivery")}>
      <View className="gap-2.5">
        {line({ ios: "person", android: "person" }, order.contactName)}
        {line({ ios: "phone", android: "call" }, formatMoroccanPhone(order.phone))}
        {line({ ios: "mappin.and.ellipse", android: "location_on" }, `${order.address}, ${pickLocalized(order.city, locale)}`)}
      </View>
    </Card>
  );
}

function CancelButton({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const cancel = () =>
    Alert.alert(t("market.orders.cancelTitle"), t("market.orders.cancelBody", { shop: order.shop.name }), [
      { text: t("market.orders.keep"), style: "cancel" },
      {
        text: t("market.orders.cancel"),
        style: "destructive",
        onPress: () => {
          selectionHaptic();
          alerts.success({ id: "order-cancel", title: t("alerts.orderCancelled") });
          cancelOrderSoon(api, order.ref, (tooLate) =>
            alerts.error({ id: "order-cancel", title: t("market.orders.cancelFailedTitle"), message: tooLate ? t("market.orders.cancelTooLate") : t("market.orders.cancelFailed") }),
          );
        },
      },
    ]);
  return (
    <View className="mt-6">
      <Pressable accessibilityRole="button" onPress={cancel} className={`h-[50px] flex-row items-center justify-center gap-2 rounded-full ${GLASS_LITE}`}>
        {({ pressed }) => (
          <View className="flex-row items-center gap-2" style={{ opacity: pressed ? 0.6 : 1 }}>
            <SymbolView name={{ ios: "xmark.circle", android: "cancel" }} size={16} tintColor={colors.danger} />
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[16px]" style={{ color: colors.danger }}>
              {t("market.orders.cancel")}
            </Text>
          </View>
        )}
      </Pressable>
      <Text maxFontSizeMultiplier={1.3} className="mt-2 px-4 text-center font-sans text-[13px] leading-[18px] text-foreground-muted">
        {t("market.orders.cancelHint")}
      </Text>
    </View>
  );
}
