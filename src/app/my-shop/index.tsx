import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert, I18nManager, Pressable, Switch, Text, View } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";
import { IconGrid } from "@/components/menu/icon-grid";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { Subpage } from "@/components/menu/subpage";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { shopInitials } from "@/lib/marketplace/catalog";
import { useApi } from "@/lib/api";
import { selectionHaptic } from "@/lib/haptics";
import { chatsHref, useChats } from "@/lib/marketplace/chats";
import { leaveShopSoon, type MyShop, retrySendShop, setDailyEmailSoon, useMyShop } from "@/lib/marketplace/my-shop";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { formatMad, formatMoroccanPhone, isMarketLocale, type MarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { useShopOrders } from "@/lib/marketplace/shop-orders";

/**
 * My shop (PLAN.md 7.2): where the shop stands (in review, live, needs changes, suspended) with the
 * one next step for each, then its details. Opened from Profile once the account runs a shop, and at
 * once after sending the form, while the save finishes in the background (rule 6).
 */
export default function MyShopScreen() {
  const { t } = useTranslation();
  const { shop, sending, reload } = useMyShop();
  // Read again each time it shows: a seller comes back here to see whether the shop was approved.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const current = shop.status === "ready" ? shop.shop : null;
  const owner = current?.role === "owner";
  const canEdit = owner && current?.status !== "suspended" && sending.status !== "sending";
  const colors = useThemeColors();
  const api = useApi();
  const confirmLeave = () =>
    Alert.alert(t("market.team.leaveTitle", { shop: current?.name ?? "" }), t("market.team.leaveBody"), [
      { text: t("market.team.cancel"), style: "cancel" },
      {
        text: t("market.team.leaveConfirm"),
        style: "destructive",
        onPress: () => {
          leaveShopSoon(api);
          if (router.canGoBack()) router.back();
          else router.replace("/home");
        },
      },
    ]);

  return (
    <Subpage
      title={current?.name ?? t("market.myShop.title")}
      backLabel={t("market.myShop.back")}
      onRefresh={reload}
      trailing={
        canEdit ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push("/my-shop/edit" as Href)} className="px-2 active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-mark">
              {t("market.myShop.edit")}
            </Text>
          </Pressable>
        ) : undefined
      }
    >
      {shop.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="mt-7 gap-4">
          <Skeleton height={150} radius={24} />
          <Skeleton height={190} radius={24} />
        </SkeletonGroup>
      ) : shop.status === "error" ? (
        <View className="mt-7">
          <ErrorState title={t("market.myShop.loadFailed")} onRetry={() => void reload()} />
        </View>
      ) : current === null ? (
        // No shop (yet): the form is the way in.
        <View className="mt-7">
          <PrimaryButton label={t("market.myShop.open")} onPress={() => router.replace("/my-shop/edit" as Href)} />
        </View>
      ) : (
        <>
          {sending.status !== "idle" && <SendingNotice failed={sending.status === "failed"} offline={sending.status === "failed" && sending.offline} />}
          <StatusCard shop={current} sending={sending.status === "sending"} />
          <SellingTiles />
          <ListGroup>
            <MessagesRow />
            <ListRow icon={{ ios: "tag", android: "sell" }} label={t("market.promotions.title")} hint={t("market.promotions.hint")} onPress={() => router.push("/my-shop/promotions" as Href)} />
          </ListGroup>
          {owner && (current.status === "approved" || current.status === "pending") && sending.status !== "sending" && <VerifiedCard verification={current.verification} />}
          {owner && (
            <ListGroup>
              <ListRow icon={{ ios: "person.2", android: "group" }} label={t("market.team.title")} hint={t("market.team.rowHint")} onPress={() => router.push("/my-shop/team" as Href)} />
            </ListGroup>
          )}
          {current.dailyEmail !== null && current.status === "approved" && <DailyEmailRow on={current.dailyEmail} />}
          <Details shop={current} />
          {!owner && (
            <>
              <Text maxFontSizeMultiplier={1.3} className="mt-4 px-2 text-left font-sans text-[13px] text-foreground-muted">
                {t("market.myShop.staffNote")}
              </Text>
              <Pressable accessibilityRole="button" onPress={confirmLeave} className="mt-6 flex-row items-center gap-2 self-start px-2 active:opacity-60">
                <SymbolView name={{ ios: "rectangle.portrait.and.arrow.right", android: "logout" }} size={16} tintColor={colors.danger} style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }} />
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px]" style={{ color: colors.danger }}>
                  {t("market.team.leave")}
                </Text>
              </Pressable>
            </>
          )}
        </>
      )}
    </Subpage>
  );
}

/** What buyers write to the shop, with how many wait for an answer to be read. */
function MessagesRow() {
  const { t } = useTranslation();
  const { unread } = useChats("shop");
  return <ListRow icon={{ ios: "bubble.left.and.bubble.right", android: "forum" }} label={t("market.chat.title")} hint={t("market.chat.shopHint")} badge={unread} onPress={() => router.push(chatsHref("shop"))} />;
}

/** The morning email about what waits for the shop: each member turns their own on or off. */
function DailyEmailRow({ on }: { on: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  return (
    <ListGroup>
      <ListRow
        icon={{ ios: "envelope", android: "mail" }}
        label={t("market.myShop.dailyEmail")}
        hint={t("market.myShop.dailyEmailHint")}
        control={
          <Switch
            accessibilityLabel={t("market.myShop.dailyEmail")}
            value={on}
            onValueChange={(value) => {
              selectionHaptic();
              setDailyEmailSoon(api, value);
            }}
            trackColor={{ true: colors.brand }}
          />
        }
      />
    </ListGroup>
  );
}

/** The background save: its wait in place, or what failed with a way to try again. */
function SendingNotice({ failed, offline }: { failed: boolean; offline: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View accessibilityLiveRegion="polite" className="mt-6 flex-row items-center gap-3 px-2">
      {failed ? (
        <>
          <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={16} tintColor={colors.danger} />
          <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[14px]" style={{ color: colors.danger }}>
            {offline ? t("market.myShop.sendFailedOffline") : t("market.myShop.sendFailed")}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={retrySendShop} className="active:opacity-60">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
              {t("market.myShop.tryAgain")}
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <PulseDots color={colors.mark} />
          <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[14px] text-foreground-muted">
            {t("market.myShop.sending")}
          </Text>
        </>
      )}
    </View>
  );
}

const STATUS_ICON: Record<MyShop["status"], SymbolViewProps["name"]> = {
  draft: { ios: "pencil", android: "edit" },
  pending: { ios: "hourglass", android: "hourglass_top" },
  approved: { ios: "checkmark.seal.fill", android: "verified" },
  rejected: { ios: "exclamationmark.bubble", android: "feedback" },
  suspended: { ios: "pause.circle", android: "pause_circle" },
};

/** Where the shop stands, in a sentence, and the one thing to do next. */
function StatusCard({ shop, sending }: { shop: MyShop; sending: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const owner = shop.role === "owner";
  const status = shop.status === "draft" ? "pending" : shop.status;
  const tone = status === "rejected" || status === "suspended" ? colors.danger : colors.mark;
  const label = {
    pending: t("market.myShop.statusPending"),
    approved: t("market.myShop.statusApproved"),
    rejected: t("market.myShop.statusRejected"),
    suspended: t("market.myShop.statusSuspended"),
  }[status];
  const title = {
    pending: t("market.myShop.pendingTitle"),
    approved: t("market.myShop.approvedTitle"),
    rejected: t("market.myShop.rejectedTitle"),
    suspended: t("market.myShop.suspendedTitle"),
  }[status];
  const body = {
    pending: t("market.myShop.pendingBody"),
    approved: t("market.myShop.approvedBody"),
    rejected: shop.reviewNote ?? t("market.myShop.rejectedNoNote"),
    suspended: t("market.myShop.suspendedBody"),
  }[status];

  return (
    <GlassSurface radius={14} className="mt-3 p-4">
      <View className="flex-row items-center gap-3.5">
        <View
          className="h-14 w-14 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.brand }}
        >
          <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[18px] text-white">
            {shopInitials(shop.name)}
          </Text>
        </View>
        <View className="flex-1">
          <View className="flex-row">
            <View
              className={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 ${tone === colors.danger ? "" : "bg-accent/25 dark:bg-accent/40"}`}
              style={tone === colors.danger ? { backgroundColor: `${colors.danger}1F` } : undefined}
            >
              <SymbolView name={STATUS_ICON[status]} size={12} tintColor={tone} />
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[12px]" style={{ color: tone }}>
                {label}
              </Text>
            </View>
          </View>
          <Text maxFontSizeMultiplier={1.2} className="mt-1.5 text-left font-sans-semibold text-[18px] leading-[23px] text-heading">
            {title}
          </Text>
        </View>
      </View>
      <Text maxFontSizeMultiplier={1.3} className="mt-3.5 text-left font-sans text-[15px] leading-[22px] text-foreground">
        {body}
      </Text>

      {!sending && owner && status === "rejected" && (
        <View className="mt-4">
          <PrimaryButton label={t("market.myShop.editAndResend")} onPress={() => router.push("/my-shop/edit" as Href)} />
        </View>
      )}
      {status === "approved" && shop.slug && (
        <SecondaryLink label={t("market.myShop.viewPage")} icon={{ ios: "storefront", android: "storefront" }} onPress={() => router.push(`/shop/${shop.slug}` as Href)} />
      )}
      {status === "suspended" && (
        <SecondaryLink label={t("market.myShop.contactNeem")} icon={{ ios: "envelope", android: "mail" }} onPress={() => router.push("/report-problem")} />
      )}
    </GlassSurface>
  );
}

/**
 * The Verified badge: what it is and how to get it, then where the request stands. Buyers see the
 * badge on the shop once Neem has checked its business document and the owner's ID.
 */
function VerifiedCard({ verification }: { verification: MyShop["verification"] }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { state } = verification;
  const icon: SymbolViewProps["name"] =
    state === "approved"
      ? { ios: "checkmark.seal.fill", android: "verified" }
      : state === "pending"
        ? { ios: "hourglass", android: "hourglass_top" }
        : state === "rejected"
          ? { ios: "exclamationmark.bubble", android: "feedback" }
          : { ios: "checkmark.seal", android: "verified" };
  const tone = state === "rejected" ? colors.danger : colors.mark;
  const title = {
    none: t("market.verify.cardTitle"),
    pending: t("market.verify.pendingTitle"),
    approved: t("market.verify.approvedTitle"),
    rejected: t("market.verify.rejectedTitle"),
  }[state];
  const body = {
    none: t("market.verify.cardBody"),
    pending: t("market.verify.pendingBody"),
    approved: t("market.verify.approvedBody"),
    rejected: verification.note ?? t("market.verify.rejectedNoNote"),
  }[state];

  return (
    <GlassSurface radius={14} className="mt-3 p-4">
      <View className="flex-row items-center gap-3">
        <View
          className={`h-10 w-10 items-center justify-center rounded-full ${state === "rejected" ? "" : "bg-accent/25 dark:bg-accent/40"}`}
          style={state === "rejected" ? { backgroundColor: `${colors.danger}1F` } : undefined}
        >
          <SymbolView name={icon} size={19} tintColor={tone} />
        </View>
        <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
          {title}
        </Text>
      </View>
      {state === "rejected" && verification.note && (
        <Text maxFontSizeMultiplier={1.2} className="mt-3.5 text-left font-sans-semibold text-[13px] text-foreground-muted">
          {t("market.verify.noteLabel")}
        </Text>
      )}
      <Text maxFontSizeMultiplier={1.3} className={`${state === "rejected" && verification.note ? "mt-1" : "mt-3"} text-left font-sans text-[15px] leading-[22px] text-foreground`}>
        {body}
      </Text>
      {(state === "none" || state === "rejected") && (
        <SecondaryLink
          label={state === "none" ? t("market.verify.start") : t("market.verify.sendAgain")}
          icon={{ ios: "checkmark.seal", android: "verified" }}
          onPress={() => router.push("/my-shop/verify" as Href)}
        />
      )}
    </GlassSurface>
  );
}

function SecondaryLink({ label, icon, onPress }: { label: string; icon: SymbolViewProps["name"]; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="mt-4 flex-row items-center gap-2 self-start active:opacity-60">
      <SymbolView name={icon} size={16} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-mark">
        {label}
      </Text>
      <SymbolView name={{ ios: "chevron.right", android: "chevron_right" }} size={12} weight="semibold" tintColor={colors.mark} style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }} />
    </Pressable>
  );
}

/** What buyers see about the shop: contact, the cities it delivers to with their fees, the policy. */
function Details({ shop }: { shop: MyShop }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const meta = useMarketplaceMeta();
  const locale: MarketLocale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const cityName = (id: string | null) => {
    const names = meta.status === "ready" ? meta.meta.cities.find((city) => city.id === id)?.names : undefined;
    return names ? pickLocalized(names, locale) : (id ?? "");
  };
  const fee = (zone: MyShop["zones"][number]) =>
    zone.fee === 0
      ? t("market.myShop.deliveryFree")
      : zone.freeOver
        ? t("market.myShop.deliveryFreeOver", { fee: formatMad(zone.fee, locale), over: formatMad(zone.freeOver, locale) })
        : formatMad(zone.fee, locale);

  return (
    <>
      <ListGroup title={t("market.myShop.contact")}>
        <ListRow icon={{ ios: "mappin.and.ellipse", android: "location_on" }} label={cityName(shop.cityId)} hint={t("market.myShop.city")} />
        {shop.phone && <ListRow icon={{ ios: "phone", android: "call" }} label={formatMoroccanPhone(shop.phone)} hint={t("market.myShop.phone")} />}
        {shop.whatsapp && shop.whatsapp !== shop.phone && (
          <ListRow icon={{ ios: "message", android: "chat" }} label={formatMoroccanPhone(shop.whatsapp)} hint={t("market.myShop.whatsapp")} />
        )}
        {shop.instagram && <ListRow icon={{ ios: "camera", android: "photo_camera" }} label={`@${shop.instagram}`} hint={t("market.myShop.instagram")} />}
      </ListGroup>

      <ListGroup title={t("market.myShop.delivery")}>
        {shop.zones.map((zone) => (
          <View key={zone.cityId} className="min-h-[52px] flex-row items-center gap-3 px-4 py-3">
            <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[15px] text-heading">
              {cityName(zone.cityId)}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="text-right font-sans text-[14px] text-foreground-muted">
              {fee(zone)}
            </Text>
          </View>
        ))}
      </ListGroup>

      <View className="mt-5 flex-row items-center gap-2 px-2">
        <SymbolView name={{ ios: "checkmark.shield", android: "verified_user" }} size={15} tintColor={colors.mark} />
        <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[13px] text-foreground-muted">
          {t("market.myShop.returnPolicyAccepted")}
        </Text>
      </View>
    </>
  );
}

/** What a seller comes for, one tap away: the orders waiting, the products, and adding one. */
function SellingTiles() {
  const { t } = useTranslation();
  const { state } = useShopOrders("new");
  return (
    <GlassSurface radius={14} className="mt-3">
      <IconGrid
        items={[
          {
            key: "orders",
            icon: { ios: "bag", android: "shopping_bag" },
            label: t("market.sellerOrders.title"),
            badge: state.status === "ready" ? state.data.counts.new : 0,
            onPress: () => router.push("/my-shop/orders" as Href),
          },
          { key: "products", icon: { ios: "shippingbox", android: "inventory_2" }, label: t("market.listing.myProducts"), onPress: () => router.push("/my-shop/products" as Href) },
          { key: "sales", icon: { ios: "chart.bar", android: "bar_chart" }, label: t("market.sellerSales.title"), onPress: () => router.push("/my-shop/sales" as Href) },
          { key: "add", icon: { ios: "plus.circle", android: "add_circle" }, label: t("market.listing.add"), onPress: () => router.push("/my-shop/products/add" as Href) },
        ]}
      />
    </GlassSurface>
  );
}
