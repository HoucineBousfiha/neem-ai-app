import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { TFunction } from "i18next";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Subpage } from "@/components/menu/subpage";
import { SwipeToDelete } from "@/components/notifications/swipe-to-delete";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useAccount } from "@/lib/account";
import { chatHref } from "@/lib/marketplace/chats";
import { offerHref } from "@/lib/marketplace/my-products";
import { orderHref } from "@/lib/marketplace/orders";
import { shopOrderHref } from "@/lib/marketplace/shop-orders";
import { type InboxNotificationDto, useInbox } from "@/lib/notifications/inbox";
import { addDays, toDateKey } from "@/lib/routine-schedule";
import { type BuyerUpdate, formatMad, isMarketLocale, type ShopUpdate } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** A notification's title and text, written now in the app's language from what was sent. */
function textOf(t: TFunction, language: string, n: InboxNotificationDto) {
  if (n.data.kind === "routine_reminder") {
    return {
      title: t(n.data.slot === "morning" ? "notifications.morningTitle" : "notifications.eveningTitle"),
      body: t("notifications.body", { product: n.data.productName }),
    };
  }
  if (n.data.kind === "simulation_failed") {
    return { title: t("notifications.simulationFailedTitle"), body: t("notifications.simulationFailedBody") };
  }
  if (n.data.kind === "shop_order") {
    return {
      title: t("notifications.shopOrderTitle", { number: n.data.orderNumber }),
      body: t("notifications.shopOrderBody", { total: formatMad(n.data.total, isMarketLocale(language) ? language : "en") }),
    };
  }
  if (n.data.kind === "shop_order_closed") {
    return { title: t(`notifications.shopOrderClosedTitle.${n.data.update}`, { number: n.data.orderNumber }), body: t(`notifications.shopOrderClosedBody.${n.data.update}`) };
  }
  if (n.data.kind === "chat") {
    return { title: t("notifications.chatTitle"), body: t("notifications.chatBody", { name: n.data.name ?? t("notifications.chatBuyer") }) };
  }
  if (n.data.kind === "shop_status") {
    return { title: t(`notifications.shopStatusTitle.${n.data.status}`), body: t(`notifications.shopStatusBody.${n.data.status}`) };
  }
  if (n.data.kind === "shop_team") {
    return n.data.event === "joined"
      ? { title: t("notifications.teamJoinedTitle"), body: t("notifications.teamJoinedBody", { name: n.data.memberName ?? t("market.team.member"), shop: n.data.shopName }) }
      : { title: t("notifications.teamRemovedTitle"), body: t("notifications.teamRemovedBody", { shop: n.data.shopName }) };
  }
  if (n.data.kind === "product_correction") {
    return n.data.status === "applied"
      ? { title: t("notifications.correctionAppliedTitle"), body: t("notifications.correctionAppliedBody", { product: n.data.productName }) }
      : { title: t("notifications.correctionDismissedTitle"), body: n.data.note ? t("notifications.correctionDismissedNote", { product: n.data.productName, note: n.data.note }) : t("notifications.correctionDismissedBody", { product: n.data.productName }) };
  }
  if (n.data.kind === "product_review") {
    return { title: t(`notifications.productReviewTitle.${n.data.status}`), body: t(`notifications.productReviewBody.${n.data.status}`, { product: n.data.productName }) };
  }
  if (n.data.kind === "shop_verification") {
    const key = n.data.status === "approved" ? "Approved" : "Rejected";
    return { title: t(`notifications.verification${key}Title`), body: t(`notifications.verification${key}Body`) };
  }
  if (n.data.kind === "order_update") {
    return {
      title: t(`notifications.orderUpdateTitle.${n.data.update}`, { number: n.data.orderNumber }),
      body: t(`notifications.orderUpdateBody.${n.data.update}`, {
        shop: n.data.shopName,
        total: formatMad(n.data.total, isMarketLocale(language) ? language : "en"),
      }),
    };
  }
  return {
    title: t("notifications.simulationReadyTitle"),
    body: n.data.productName ? t("notifications.simulationReadyBody", { product: n.data.productName }) : t("notifications.simulationReadyBodyGeneric"),
  };
}

const ORDER_UPDATE_ICONS = {
  confirmed: { ios: "checkmark.circle", android: "check_circle" },
  shipped: { ios: "shippingbox", android: "local_shipping" },
  delivered: { ios: "house", android: "home" },
  rejected: { ios: "xmark.circle", android: "cancel" },
  cancelled: { ios: "xmark.circle", android: "cancel" },
  timeout: { ios: "clock", android: "schedule" },
  return_accepted: { ios: "arrow.uturn.backward.circle", android: "assignment_return" },
  return_refused: { ios: "xmark.circle", android: "cancel" },
  return_won: { ios: "checkmark.seal", android: "verified" },
  return_lost: { ios: "scale.3d", android: "gavel" },
  return_refunded: { ios: "banknote", android: "payments" },
} as const satisfies Record<BuyerUpdate, SymbolViewProps["name"]>;

const SHOP_UPDATE_ICONS = {
  buyer_cancelled: { ios: "xmark.circle", android: "cancel" },
  admin_cancelled: { ios: "xmark.circle", android: "cancel" },
  timeout: { ios: "xmark.circle", android: "cancel" },
  return_requested: { ios: "arrow.uturn.backward.circle", android: "assignment_return" },
  return_disputed: { ios: "exclamationmark.bubble", android: "report" },
  return_buyer_won: { ios: "scale.3d", android: "gavel" },
  return_shop_won: { ios: "checkmark.seal", android: "verified" },
} as const satisfies Record<ShopUpdate, SymbolViewProps["name"]>;

const SHOP_STATUS_ICONS = {
  approved: { ios: "storefront", android: "storefront" },
  rejected: { ios: "exclamationmark.bubble", android: "feedback" },
  suspended: { ios: "pause.circle", android: "pause_circle" },
  reinstated: { ios: "play.circle", android: "play_circle" },
} as const satisfies Record<"approved" | "rejected" | "suspended" | "reinstated", SymbolViewProps["name"]>;

const iconOf = (n: InboxNotificationDto): SymbolViewProps["name"] =>
  n.data.kind === "order_update"
    ? ORDER_UPDATE_ICONS[n.data.update]
    : n.data.kind === "shop_order_closed"
    ? SHOP_UPDATE_ICONS[n.data.update]
    : n.data.kind === "shop_status"
    ? SHOP_STATUS_ICONS[n.data.status]
    : n.data.kind === "shop_team"
    ? n.data.event === "joined"
      ? { ios: "person.badge.plus", android: "person_add" }
      : { ios: "person.badge.minus", android: "person_remove" }
    : n.data.kind === "product_correction"
    ? n.data.status === "applied"
      ? { ios: "checkmark.circle", android: "check_circle" }
      : { ios: "text.bubble", android: "chat_bubble" }
    : n.data.kind === "product_review"
    ? n.data.status === "published"
      ? { ios: "checkmark.circle", android: "check_circle" }
      : { ios: "exclamationmark.bubble", android: "feedback" }
    : n.data.kind === "shop_verification"
    ? n.data.status === "approved"
      ? { ios: "checkmark.seal", android: "verified" }
      : { ios: "doc.badge.ellipsis", android: "description" }
    : n.data.kind === "chat"
    ? { ios: "bubble.left.and.bubble.right", android: "forum" }
    : n.data.kind === "shop_order"
    ? { ios: "bag", android: "shopping_bag" }
    : n.data.kind === "simulation_ready"
    ? { ios: "sparkles", android: "auto_awesome" }
    : n.data.kind === "simulation_failed"
      ? { ios: "arrow.clockwise", android: "refresh" }
      : n.data.slot === "morning"
      ? { ios: "sun.max", android: "wb_sunny" }
      : { ios: "moon", android: "dark_mode" };

/** "Today 9:41", "Yesterday 20:00" or "Oct 12, 9:41", in the app's language. */
function whenOf(t: TFunction, language: string, iso: string) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });
  const day = toDateKey(date);
  const today = toDateKey(new Date());
  if (day === today) return `${t("inbox.today")} · ${time}`;
  if (day === addDays(today, -1)) return `${t("inbox.yesterday")} · ${time}`;
  return `${date.toLocaleDateString(language, { day: "numeric", month: "short" })} · ${time}`;
}

/**
 * Notifications: the routine reminders and "your simulation is ready" notifications the user was
 * sent, newest first. Read all and clear all at the bottom; each one opens where its push leads
 * (and counts as read), and can be marked read or deleted on its own, or swiped away.
 */
export default function NotificationsScreen() {
  const { t } = useTranslation();
  const inbox = useInbox();
  const { state: account } = useAccount();
  const freeSimulation = account.status === "ready" && account.account.freeSimulation;

  // Fresh each time the screen shows (a reminder may have arrived since).
  const { reload } = inbox;
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const open = (n: InboxNotificationDto) => {
    inbox.markRead(n.id);
    if (n.data.kind === "routine_reminder") {
      // Today's tasks; during the free simulation there is no schedule yet.
      if (!freeSimulation) router.navigate("/home");
      return;
    }
    if (n.data.kind === "shop_order" || n.data.kind === "shop_order_closed") {
      router.push(shopOrderHref(n.data.orderNumber));
      return;
    }
    if (n.data.kind === "chat") {
      router.push(chatHref(n.data.side, n.data.chat));
      return;
    }
    if (n.data.kind === "order_update") {
      router.push(orderHref(n.data.orderNumber));
      return;
    }
    if (n.data.kind === "shop_verification" || n.data.kind === "shop_status") {
      router.push("/my-shop");
      return;
    }
    if (n.data.kind === "product_correction") {
      router.push(offerHref(n.data.slug));
      return;
    }
    if (n.data.kind === "product_review") {
      router.push(n.data.status === "published" ? offerHref(n.data.slug) : ("/my-shop/products" as Href));
      return;
    }
    if (n.data.kind === "shop_team") {
      if (n.data.event === "joined") router.push("/my-shop/team" as Href);
      return;
    }
    router.navigate({
      pathname: freeSimulation ? "/free-simulation/simulation" : "/simulate/simulation",
      params: { simulationId: n.data.simulationId },
    });
  };

  const clearAll = () =>
    Alert.alert(t("inbox.clearTitle"), t("inbox.clearBody"), [
      { text: t("inbox.cancel"), style: "cancel" },
      { text: t("inbox.clearConfirm"), style: "destructive", onPress: inbox.clearAll },
    ]);

  const list = inbox.notifications;
  const hasAny = inbox.status === "ready" && list.length > 0;

  return (
    <Subpage
      onRefresh={reload}
      title={t("inbox.title")}
      subtitle={t("inbox.subtitle")}
      backLabel={t("assistant.back")}
      // Read all and Clear all at the bottom, within reach of the thumb.
      footer={
        hasAny ? (
          <View className="flex-row gap-3">
            <FooterAction
              label={t("inbox.readAll")}
              icon={{ ios: "envelope.open", android: "drafts" }}
              onPress={inbox.readAll}
              disabled={inbox.unread === 0}
            />
            <FooterAction label={t("inbox.clearAll")} icon={{ ios: "trash", android: "delete" }} onPress={clearAll} />
          </View>
        ) : undefined
      }
    >

      {inbox.status === "loading" && (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-6 gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={76} radius={20} />
          ))}
        </SkeletonGroup>
      )}

      {inbox.status === "error" && (
        <View className="mt-6">
          <ErrorState body={t("inbox.loadFailed")} onRetry={() => void reload()} />
        </View>
      )}

      {inbox.status === "ready" && list.length === 0 && <EmptyInbox />}

      {hasAny && (
        // Swipe a notification away to delete it (the gesture root covers just this list).
        <GestureHandlerRootView>
          <GlassSurface radius={16} className="mt-6 overflow-hidden">
            {list.map((n, i) => (
              <Animated.View key={n.id} layout={LinearTransition.duration(220)} exiting={FadeOut.duration(120)}>
                {/* A divider View, not a border: side borders don't flip in RTL here. */}
                {i > 0 && <View className="mx-4 bg-border" style={{ height: StyleSheet.hairlineWidth }} />}
                <SwipeToDelete onDelete={() => inbox.remove(n.id)}>
                  <NotificationRow notification={n} onOpen={() => open(n)} onRead={() => inbox.markRead(n.id)} onDelete={() => inbox.remove(n.id)} />
                </SwipeToDelete>
              </Animated.View>
            ))}
          </GlassSurface>
        </GestureHandlerRootView>
      )}
    </Subpage>
  );
}

/** A glass capsule at the bottom of the screen (Read all, Clear all), sharing the width with its neighbour. */
function FooterAction({
  label,
  icon,
  onPress,
  disabled = false,
}: {
  label: string;
  icon: SymbolViewProps["name"];
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className="flex-1">
      {({ pressed }) => (
        <View
          className={`h-[50px] flex-row items-center justify-center gap-2 rounded-full ${GLASS_LITE}`}
          style={{ opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }}
        >
          <SymbolView name={icon} size={16} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="text-left font-sans-medium text-[16px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * One notification: its icon, title and text, when it came, and a dot while unread. Tapping it
 * opens where it leads; the buttons at the end mark it read (while unread) or delete it.
 */
function NotificationRow({
  notification,
  onOpen,
  onRead,
  onDelete,
}: {
  notification: InboxNotificationDto;
  onOpen: () => void;
  onRead: () => void;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const { title, body } = textOf(t, i18n.language, notification);
  const unread = !notification.read;
  const when = whenOf(t, i18n.language, notification.createdAt);

  return (
    <View className={`flex-row items-start gap-3 py-3.5 pe-2 ps-4 ${unread ? "bg-accent/10 dark:bg-accent/15" : ""}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[unread ? t("inbox.unread") : null, title, body, when].filter(Boolean).join(", ")}
        onPress={onOpen}
        className="flex-1 flex-row items-start gap-3"
      >
        {({ pressed }) => (
          <>
            <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-[12px] bg-accent/25 dark:bg-accent/40" style={{ opacity: pressed ? 0.6 : 1 }}>
              <SymbolView name={iconOf(notification)} size={17} tintColor={colors.mark} />
            </View>
            <View className="flex-1" style={{ opacity: pressed ? 0.6 : 1 }}>
              <View className="flex-row items-center gap-2">
                <Text
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  className={`flex-shrink text-left text-[15px] text-heading ${unread ? "font-sans-semibold" : "font-sans-medium"}`}
                >
                  {title}
                </Text>
                {unread && <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.mark }} />}
              </View>
              <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="mt-0.5 text-left font-sans text-[14px] leading-[19px] text-foreground">
                {body}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[12px] text-foreground-muted">
                {when}
              </Text>
            </View>
          </>
        )}
      </Pressable>
      <View className="flex-row items-center">
        {unread && <RowButton icon={{ ios: "envelope.open", android: "drafts" }} label={t("inbox.markRead")} onPress={onRead} />}
        <RowButton icon={{ ios: "trash", android: "delete" }} label={t("inbox.delete")} onPress={onDelete} />
      </View>
    </View>
  );
}

function RowButton({ icon, label, onPress }: { icon: SymbolViewProps["name"]; label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} className="h-9 w-9 items-center justify-center">
      {({ pressed }) => <SymbolView name={icon} size={16} tintColor={colors.foregroundMuted} style={{ opacity: pressed ? 0.5 : 1 }} />}
    </Pressable>
  );
}

function EmptyInbox() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={16} className="mt-6 items-center px-6 py-8">
      <SymbolView name={{ ios: "bell", android: "notifications_none" }} size={28} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-sans-semibold text-[18px] leading-[23px] text-heading">
        {t("inbox.emptyTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("inbox.emptyBody")}
      </Text>
    </GlassSurface>
  );
}
