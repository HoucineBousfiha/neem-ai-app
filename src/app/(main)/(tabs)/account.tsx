import { useUser } from "@clerk/expo";
import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, useWindowDimensions, View } from "react-native";

import { NeemMark } from "@/components/brand/neem-mark";
import { GlassSurface } from "@/components/glass/glass-surface";
import { CARD_GAP, ProductGrid, ProductRail } from "@/components/market/product-card";
import { SectionTitle } from "@/components/market/section-title";
import { IconGrid } from "@/components/menu/icon-grid";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { HeaderButton } from "@/components/page/page-header";
import { SimulationAllowanceMeter } from "@/components/profile/simulation-allowance-meter";
import { UserAvatar } from "@/components/profile/user-avatar";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useCatalog } from "@/lib/marketplace/catalog";
import { chatsHref, useChats } from "@/lib/marketplace/chats";
import { useEveryCity, useShownCities } from "@/lib/marketplace/city";
import type { SearchResults } from "@/lib/marketplace/explore";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { type BuyerOrderTab, buyerTabOf, ordersHref, useOrders } from "@/lib/marketplace/orders";
import { useRecentCards } from "@/lib/marketplace/history";
import { useShopOrders } from "@/lib/marketplace/shop-orders";
import { useInbox } from "@/lib/notifications/inbox";
import { usePlus } from "@/lib/purchases";
import { useRequireAccount } from "@/lib/require-account";
import { useSimulationAllowance } from "@/lib/use-simulation-allowance";
import { displayFullName, isPrivateRelayEmail } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

/**
 * Profile (PLAN.md 7.2): what a shopper comes back for, and nothing to configure. Who they are, their
 * orders by where they stand, their favorites and shop, their skin, then what they viewed. The gear
 * opens Settings, where every choice about the app lives (src/app/settings.tsx). A guest sees the
 * same page with a way to sign in; what needs an account asks for it when tapped.
 */
export default function ProfileTab() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { isSignedIn } = useUser();
  const { state, retry, refresh } = useAccount();
  const requireAccount = useRequireAccount();
  const plus = usePlus();
  const orders = useOrders();
  const inbox = useInbox();
  const { reload: reloadInbox } = inbox;
  const { refresh: refreshOrders } = orders;
  const chats = useChats("buyer", isSignedIn === true);
  const city = useShownCities();
  const recent = useRecentCards(useEveryCity(), isSignedIn === true);
  // More to explore under everything: the same products as Home's grid, read once and shared.
  const grid = useCatalog<SearchResults>(`/api/marketplace/search?ai=0&city=${encodeURIComponent(city)}`);
  const suggested = grid.state.status === "ready" ? grid.state.data.cards.filter((card) => !recent.some((seen) => seen.slug === card.slug)).slice(0, 10) : [];
  // Counts stay current: read again each time the tab opens.
  useFocusEffect(
    useCallback(() => {
      void refreshOrders().catch(() => {});
      if (isSignedIn) void reloadInbox();
    }, [refreshOrders, reloadInbox, isSignedIn]),
  );
  const pullToRefresh = useCallback(
    () => Promise.all([state.status === "error" ? retry() : refresh(), refreshOrders()]),
    [state.status, retry, refresh, refreshOrders],
  );

  const waiting = (tab: BuyerOrderTab) => (orders.state.status === "ready" ? orders.state.orders.filter((order) => buyerTabOf(order.status) === tab).length : 0);
  const withAccount = (href: Href) => () => requireAccount(() => router.push(href));
  const askNeem = () => requireAccount((account) => router.push(plus || account.isPro ? "/assistant" : "/paywall"));

  return (
    <TabScreen
      title={t("market.profile.title")}
      trailing={
        <View className="-me-2.5 flex-row">
          {isSignedIn && (
            <View>
              <HeaderButton
                icon={{ ios: "bell", android: "notifications" }}
                label={inbox.unread > 0 ? t("market.home.notificationsUnread", { count: inbox.unread }) : t("market.home.notifications")}
                onPress={() => router.push("/notifications")}
              />
              {inbox.unread > 0 && <UnreadDot />}
            </View>
          )}
          <HeaderButton icon={{ ios: "gearshape", android: "settings" }} label={t("market.settings.title")} onPress={() => router.push("/settings" as Href)} />
        </View>
      }
      scrolled={state.status === "ready" ? <MemberBar plus={plus} /> : undefined}
      scrolledAt={MEMBER_ROW}
      onRefresh={pullToRefresh}
    >
      {state.status === "signed-out" ? (
        <GuestCard />
      ) : state.status === "loading" ? (
        <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row items-center gap-3.5 py-2">
          <Skeleton width={56} height={56} radius={28} />
          <View className="gap-2">
            <Skeleton width={150} height={16} />
            <Skeleton width={80} height={12} />
          </View>
        </SkeletonGroup>
      ) : state.status === "error" ? (
        <ErrorState body={t("market.profile.accountError")} onRetry={retry} />
      ) : (
        <Member plus={plus} />
      )}

      <GlassSurface radius={14} className="mt-3">
        <View className="px-4 pt-3.5">
          <SectionTitle action={t("market.profile.viewAll")} onAction={() => router.push(ordersHref("all"))}>
            {t("market.profile.myOrders")}
          </SectionTitle>
        </View>
        <IconGrid
          items={[
            { key: "placed", icon: { ios: "phone", android: "call" }, label: t("market.orders.tab.placed"), badge: waiting("placed"), onPress: () => router.push(ordersHref("placed")) },
            { key: "active", icon: { ios: "shippingbox", android: "local_shipping" }, label: t("market.orders.tab.active"), badge: waiting("active"), onPress: () => router.push(ordersHref("active")) },
            { key: "delivered", icon: { ios: "checkmark.circle", android: "check_circle" }, label: t("market.orders.tab.delivered"), onPress: () => router.push(ordersHref("delivered")) },
            { key: "closed", icon: { ios: "xmark.circle", android: "cancel" }, label: t("market.orders.tab.closed"), onPress: () => router.push(ordersHref("closed")) },
          ]}
        />
      </GlassSurface>

      <ListGroup>
        <ListRow
          icon={{ ios: "bubble.left.and.bubble.right", android: "forum" }}
          label={t("market.chat.title")}
          hint={t("market.chat.buyerHint")}
          badge={chats.unread}
          onPress={withAccount(chatsHref("buyer"))}
        />
        <ListRow icon={{ ios: "heart", android: "favorite_border" }} label={t("market.favorites.title")} onPress={withAccount("/favorites" as Href)} />
        <ListRow icon={{ ios: "clock.arrow.circlepath", android: "history" }} label={t("market.history.title")} hint={t("market.history.hint")} onPress={() => router.push("/browsing-history" as Href)} />
        <ShopRow />
        <ListRow icon={{ ios: "bubble.left.and.text.bubble.right", android: "chat" }} label={t("market.home.askTile")} hint={t("market.home.askTileBody")} onPress={askNeem} />
      </ListGroup>

      <GlassSurface radius={14} className="mt-5">
        <View className="px-4 pt-3.5">
          <SectionTitle>{t("market.profile.mySkin")}</SectionTitle>
        </View>
        <IconGrid
          items={[
            { key: "history", icon: { ios: "sparkles", android: "auto_awesome" }, label: t("market.profile.toolSimulations"), onPress: withAccount("/history") },
            { key: "routine", icon: { ios: "calendar", android: "calendar_month" }, label: t("market.profile.toolRoutine"), onPress: withAccount("/routine") },
            { key: "face", icon: { ios: "face.smiling", android: "face" }, label: t("market.profile.toolFace"), onPress: withAccount("/face-model") },
            // Neem Plus: Free members see the plans instead.
            { key: "report", icon: { ios: "doc.text", android: "description" }, label: t("market.profile.toolReport"), onPress: withAccount(plus ? "/skincare-report" : "/paywall") },
          ]}
        />
      </GlassSurface>

      {state.status === "ready" && !plus && <PlusRow />}

      {recent.length > 0 && (
        <View className="mt-6">
          <SectionTitle action={t("market.home.seeAll")} onAction={() => router.push("/browsing-history" as Href)}>
            {t("market.home.recent")}
          </SectionTitle>
          <View className="-mx-4">
            <ProductRail products={recent} cardWidth={Math.floor((width - 16 - CARD_GAP * 2) / 2.4)} gutter={16} />
          </View>
        </View>
      )}

      {suggested.length > 0 && (
        <View className="mt-6">
          <SectionTitle>{t("market.home.gridTitle")}</SectionTitle>
          <View className="mt-2">
            <ProductGrid products={suggested} width={width - 32} />
          </View>
        </View>
      )}
    </TabScreen>
  );
}

function UnreadDot() {
  const colors = useThemeColors();
  return <View pointerEvents="none" className="absolute end-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-canvas" style={{ backgroundColor: colors.danger }} />;
}

/** For a guest: what an account adds, and the way in. Sign-in comes back here. */
function GuestCard() {
  const { t } = useTranslation();
  return (
    <View className="pb-2">
      <Text maxFontSizeMultiplier={1.3} className="mb-3.5 text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
        {t("market.profile.guestBody")}
      </Text>
      <PrimaryButton label={t("market.profile.signIn")} onPress={() => router.push("/sign-in")} />
    </View>
  );
}

/** The member's row (a 56 pt photo and its padding): scrolled by this much, it has left the page. */
const MEMBER_ROW = 64;

/** A real name, else a readable email; Apple relay addresses are left out. */
function useMemberName() {
  const { t } = useTranslation();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  return displayFullName(user) ?? (email && !isPrivateRelayEmail(email) ? email : t("menu.profile"));
}

/** Who is signed in, small, in the header once the row below has scrolled away. */
function MemberBar({ plus }: { plus: boolean }) {
  const { t } = useTranslation();
  const name = useMemberName();
  const plan = plus ? t("menu.planPlus") : t("menu.planFree");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${plan}`} onPress={() => router.push("/profile")} className="flex-row items-center gap-2.5 active:opacity-60">
      <UserAvatar size={34} />
      <View className="flex-1">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[15px] leading-[19px] text-heading">
          {name}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
          {plan}
        </Text>
      </View>
    </Pressable>
  );
}

/** Who is signed in (photo, name, plan), opening the account; the day's simulations for Neem Plus. */
function Member({ plus }: { plus: boolean }) {
  const { t } = useTranslation();
  const [opens, setOpens] = useState(0);
  useFocusEffect(useCallback(() => setOpens((n) => n + 1), []));
  const allowance = useSimulationAllowance(plus, opens);
  const name = useMemberName();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push("/profile")} className="flex-row items-center gap-3.5 py-2 active:opacity-60">
        <UserAvatar size={56} />
        <View className="flex-1">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] text-heading">
            {name}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[14px] text-foreground-muted">
            {plus ? t("menu.planPlus") : t("menu.planFree")}
          </Text>
        </View>
        <Chevron />
      </Pressable>
      {plus && allowance !== null && (
        <GlassSurface radius={14} className="mt-2 px-4 py-3.5">
          <SimulationAllowanceMeter allowance={allowance} />
        </GlassSurface>
      )}
    </>
  );
}

function Chevron() {
  const colors = useThemeColors();
  return (
    <SymbolView
      name={{ ios: "chevron.right", android: "chevron_right" }}
      size={14}
      weight="semibold"
      tintColor={colors.foregroundMuted}
      style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
    />
  );
}

/** Neem Plus in one line: what it adds, and the way to the plans. */
function PlusRow() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push("/paywall")}
      className="mt-5 flex-row items-center gap-3.5 rounded-[14px] px-4 py-3.5 active:opacity-70"
      style={{ backgroundColor: `${colors.plusHoney}26` }}
    >
      <NeemMark size={30} plus color={colors.plusText} />
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
          {t("market.profile.plusRow")}
        </Text>
        <Text maxFontSizeMultiplier={1.25} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
          {t("market.profile.plusRowHint")}
        </Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

/**
 * "Open your shop" (PLAN.md 7.2), or the shop's name with where it stands and the orders waiting for
 * it. A guest signs in first, then lands on My shop, which offers the form when there is no shop.
 */
function ShopRow() {
  const { t } = useTranslation();
  const requireAccount = useRequireAccount();
  const { shop, reload } = useMyShop();
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const current = shop.status === "ready" ? shop.shop : null;
  const noShop = shop.status === "ready" && current === null;
  const status = current ? (current.status === "draft" ? "pending" : current.status) : null;
  const statusLabel = status
    ? {
        pending: t("market.myShop.statusPending"),
        approved: t("market.myShop.statusApproved"),
        rejected: t("market.myShop.statusRejected"),
        suspended: t("market.myShop.statusSuspended"),
      }[status]
    : null;
  const icon = { ios: "storefront", android: "storefront" } as const;

  if (current) {
    return <MyShopRow name={current.name} hint={`${t("market.myShop.title")} · ${statusLabel}`} />;
  }
  return (
    <ListRow
      icon={icon}
      label={t("market.myShop.open")}
      hint={t("market.myShop.openHint")}
      onPress={() => requireAccount(() => router.push((noShop ? "/my-shop/edit" : "/my-shop") as Href))}
    />
  );
}

/** The seller's shop, with how many new orders and messages wait. */
function MyShopRow({ name, hint }: { name: string; hint: string }) {
  const { state } = useShopOrders("new");
  const { unread } = useChats("shop");
  return (
    <ListRow
      icon={{ ios: "storefront", android: "storefront" }}
      label={name}
      hint={hint}
      badge={(state.status === "ready" ? state.data.counts.new : 0) + unread}
      onPress={() => router.push("/my-shop" as Href)}
    />
  );
}
