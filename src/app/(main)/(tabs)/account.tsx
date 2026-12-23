import { useUser } from "@clerk/expo";
import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { NeemLoader } from "@/components/brand/neem-loader";
import { NeemMark } from "@/components/brand/neem-mark";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { GlassSurface } from "@/components/glass/glass-surface";
import { AboutMenu } from "@/components/menu/about-menu";
import { LanguageSelect } from "@/components/menu/language-select";
import { ListGroup, ListRow } from "@/components/menu/list-group";
import { LogOutButton } from "@/components/menu/log-out-button";
import { SimulationAllowanceMeter } from "@/components/profile/simulation-allowance-meter";
import { UserAvatar } from "@/components/profile/user-avatar";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { ErrorState } from "@/components/states/error-state";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { useMyShop } from "@/lib/marketplace/my-shop";
import { useRequireAccount } from "@/lib/require-account";
import { openLegalPage } from "@/lib/legal";
import { useInbox } from "@/lib/notifications/inbox";
import { useNotificationPermission } from "@/lib/notifications/push";
import { usePlus } from "@/lib/purchases";
import { appVersion, rateApp, reviewUrl, shareApp } from "@/lib/support";
import { displayFullName, isPrivateRelayEmail } from "@/lib/user-name";
import { useAccountLanguage } from "@/lib/use-account-language";
import { useSimulationAllowance } from "@/lib/use-simulation-allowance";
import { useAppearanceSetting } from "@/theme/appearance";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * Profile tab (it took over the side menu): for a signed-in member, the account and its plan, the
 * user's skin setup (face, My routine, History, Skincare Report), the app's preferences, support,
 * privacy and log out. A guest sees a sign-in card, then preferences, support and legal links
 * (what needs an account stays out of sight until then). The "i" button holds version and legal links.
 */
export default function ProfileTab() {
  const { t } = useTranslation();
  const motion = useMotion();
  const { state, retry, refresh } = useAccount();
  // A failed account load starts over; a loaded one is read again in place.
  const pullToRefresh = useCallback(async () => (state.status === "error" ? retry() : refresh()), [state.status, retry, refresh]);
  const [appearance, setAppearance] = useAppearanceSetting();
  const language = useAccountLanguage();
  const signedOut = state.status === "signed-out";
  const requireAccount = useRequireAccount();

  return (
    <TabScreen title={t("market.profile.title")} trailing={<AboutMenu />} onRefresh={pullToRefresh}>
      {signedOut && (
        <Animated.View entering={motion.rise(100)}>
          <GuestCard />
        </Animated.View>
      )}
      {state.status === "loading" && <AccountLoading />}
      {state.status === "error" && (
        <View className="mt-6">
          <ErrorState body={t("market.profile.accountError")} onRetry={retry} />
        </View>
      )}
      {state.status === "ready" && <MemberSections />}

      <ListGroup title={t("market.profile.shopping")}>
        <ListRow
          icon={{ ios: "heart", android: "favorite_border" }}
          label={t("market.favorites.title")}
          hint={t("market.profile.favoritesHint")}
          onPress={() => requireAccount(() => router.push("/favorites" as Href))}
        />
        <ListRow
          icon={{ ios: "bag", android: "shopping_bag" }}
          label={t("market.orders.title")}
          hint={t("market.profile.ordersHint")}
          onPress={() => router.push("/orders" as Href)}
        />
        <ShopRow />
      </ListGroup>

      <ListGroup title={t("menu.app")}>
        <ListRow
          icon={{ ios: "globe", android: "language" }}
          label={t("menu.language")}
          control={<LanguageSelect value={language.language} disabled={language.busy} onChange={(next) => void language.change(next)} />}
        />
        {!signedOut && <NotificationRow />}
      </ListGroup>

      <ListGroup title={t("menu.appearance")}>
        <View className="px-3.5 pb-3.5 pt-4">
          <AppearancePicker value={appearance} onChange={setAppearance} />
        </View>
      </ListGroup>

      <ListGroup title={t("menu.support")}>
        <ListRow
          icon={{ ios: "play.circle", android: "play_circle" }}
          label={t("market.profile.demo")}
          hint={t("market.profile.demoHint")}
          onPress={() => router.push("/demo")}
        />
        <ListRow
          icon={{ ios: "questionmark.circle", android: "help" }}
          label={t("menu.helpSupport")}
          hint={t("menu.helpSupportHint")}
          onPress={() => openLegalPage("support")}
        />
        {!signedOut && (
          <ListRow
            icon={{ ios: "exclamationmark.bubble", android: "feedback" }}
            label={t("menu.reportProblem")}
            hint={t("menu.reportProblemHint")}
            onPress={() => router.push("/report-problem")}
          />
        )}
        {reviewUrl && <ListRow icon={{ ios: "star", android: "star" }} label={t("menu.rate")} hint={t("menu.rateHint")} onPress={rateApp} />}
        <ListRow
          icon={{ ios: "square.and.arrow.up", android: "share" }}
          label={t("menu.share")}
          hint={t("menu.shareHint")}
          onPress={() => void shareApp(t("menu.shareMessage"))}
        />
      </ListGroup>

      <ListGroup title={t("menu.privacyLegal")}>
        {!signedOut && (
          <ListRow
            icon={{ ios: "hand.raised", android: "privacy_tip" }}
            label={t("menu.privacyCenter")}
            hint={t("menu.privacyCenterHint")}
            onPress={() => router.push("/privacy-center")}
          />
        )}
        <ListRow icon={{ ios: "lock.shield", android: "shield" }} label={t("menu.privacyPolicy")} onPress={() => openLegalPage("privacy")} />
        <ListRow icon={{ ios: "doc.text", android: "description" }} label={t("menu.terms")} onPress={() => openLegalPage("terms")} />
      </ListGroup>

      <View className="mt-8">
        {!signedOut && <LogOutButton />}
        <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-sans text-[12px] text-foreground-muted">
          {`Neem · ${t("menu.version", { version: appVersion })}`}
        </Text>
      </View>
    </TabScreen>
  );
}

/** For a guest: what an account adds, and the way in. Sign-in comes back here. */
function GuestCard() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={26} className="mt-6 px-5 pb-5 pt-5">
      <View className="h-12 w-12 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
        <SymbolView name={{ ios: "person.crop.circle", android: "account_circle" }} size={26} tintColor={colors.mark} />
      </View>
      <Text maxFontSizeMultiplier={1.2} className="mt-3 text-left font-display text-[24px] leading-[30px] text-heading">
        {t("market.profile.guestTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mb-5 mt-1 text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
        {t("market.profile.guestBody")}
      </Text>
      <PrimaryButton label={t("market.profile.signIn")} onPress={() => router.push("/sign-in")} />
    </GlassSurface>
  );
}

/** The member's own sections: account, plan, skin setup. */
function MemberSections() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { user } = useUser();
  const isPro = usePlus();
  // The inbox's count, and the day's simulations for Plus: read again each time the tab opens.
  const inbox = useInbox();
  const { reload: reloadInbox } = inbox;
  const [opens, setOpens] = useState(0);
  useFocusEffect(
    useCallback(() => {
      void reloadInbox();
      setOpens((n) => n + 1);
    }, [reloadInbox]),
  );
  const allowance = useSimulationAllowance(isPro, opens);
  const email = user?.primaryEmailAddress?.emailAddress;
  // A real name, else a readable email; Apple relay addresses are left out.
  const name = displayFullName(user) ?? (email && !isPrivateRelayEmail(email) ? email : null);
  const open = (href: Href) => router.push(href);

  return (
    <>
      <ListGroup>
        <ListRow
          leading={
            <GlassSurface radius={25} elevated={false} style={{ padding: 2 }}>
              <UserAvatar size={46} />
            </GlassSurface>
          }
          label={name || t("menu.profile")}
          hint={isPro ? t("menu.planPlus") : t("menu.planFree")}
          onPress={() => open("/profile")}
        />
        <ListRow
          icon={{ ios: "bell", android: "notifications" }}
          label={t("menu.inbox")}
          hint={t("menu.inboxHint")}
          badge={inbox.unread}
          onPress={() => open("/notifications")}
        />
      </ListGroup>

      {/* Plus members have nothing to upgrade to: they see their simulations for the day instead. */}
      {isPro && allowance !== null && (
        <GlassSurface radius={24} className="mt-4 px-5 py-4">
          <SimulationAllowanceMeter allowance={allowance} />
        </GlassSurface>
      )}
      {!isPro && (
        <GlassSurface radius={24} className="mt-4 px-5 pb-5 pt-[18px]">
          {/* A large, faint Plus symbol bleeding off the top end corner, clipped to the card. */}
          <View
            pointerEvents="none"
            className="absolute inset-0 overflow-hidden rounded-[24px]"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View className="absolute -end-7 -top-6 opacity-[0.14] dark:opacity-[0.2]">
              <NeemMark size={150} plus color={colors.plusHoney} />
            </View>
          </View>
          <View className="items-start">
            <NeemPlusLockup size="sm" />
          </View>
          <Text maxFontSizeMultiplier={1.2} className="mt-3 text-left font-display text-[22px] leading-[28px] text-heading">
            {t("menu.upgradeTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mb-4 mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
            {t("menu.upgradeBody")}
          </Text>
          <PrimaryButton compact label={t("menu.upgrade")} onPress={() => open("/paywall")} />
        </GlassSurface>
      )}

      <ListGroup title={t("menu.yourSkin")}>
        <ListRow icon={{ ios: "face.smiling", android: "face" }} label={t("menu.faceModel")} hint={t("menu.faceModelHint")} onPress={() => open("/face-model")} />
        <ListRow
          icon={{ ios: "calendar", android: "calendar_month" }}
          label={t("market.profile.routine")}
          hint={t("market.profile.routineHint")}
          onPress={() => open("/routine")}
        />
        <ListRow
          icon={{ ios: "clock.arrow.circlepath", android: "history" }}
          label={t("menu.history")}
          hint={t("menu.historyHint")}
          onPress={() => open("/history")}
        />
        <ListRow
          icon={{ ios: "doc.richtext", android: "picture_as_pdf" }}
          label={t("menu.skincareReport")}
          hint={isPro ? t("menu.skincareReportHint") : t("menu.skincareReportPlusHint")}
          // Neem Plus: Free members see the plans instead.
          onPress={() => open(isPro ? "/skincare-report" : "/paywall")}
        />
      </ListGroup>
    </>
  );
}

/** Notifications: whether they can reach this phone; opens the system settings. */
function NotificationRow() {
  const { t } = useTranslation();
  const notifications = useNotificationPermission();
  return (
    <ListRow
      icon={{ ios: "bell.badge", android: "notifications_active" }}
      label={t("menu.notificationSettings")}
      hint={notifications.permission === "granted" ? t("menu.notificationsOn") : t("menu.notificationsOff")}
      onPress={notifications.permission === "unavailable" ? undefined : notifications.openSettings}
    />
  );
}

/**
 * A signed-in account still loading: the Neem loader, in the space the account card and the Plus
 * card will take (so nothing below moves when they arrive).
 */
function AccountLoading() {
  const { t } = useTranslation();
  const motion = useMotion();
  return (
    <Animated.View
      entering={motion.fadeIn}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("simulationFlow.loading")}
      className="mt-6 h-[226px] items-center justify-center"
    >
      <NeemLoader size={180} />
    </Animated.View>
  );
}

/**
 * "Open your shop" (PLAN.md 7.2), or "My shop" with where it stands once the account runs one. A
 * guest signs in first, then lands on My shop, which offers the form when there is no shop.
 */
function ShopRow() {
  const { t } = useTranslation();
  const requireAccount = useRequireAccount();
  const { shop, reload } = useMyShop();
  // The status hint stays current: read again whenever Profile shows.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const current = shop.status === "ready" ? shop.shop : null;
  const status = current ? (current.status === "draft" ? "pending" : current.status) : null;
  const statusLabel = status
    ? {
        pending: t("market.myShop.statusPending"),
        approved: t("market.myShop.statusApproved"),
        rejected: t("market.myShop.statusRejected"),
        suspended: t("market.myShop.statusSuspended"),
      }[status]
    : null;
  const noShop = shop.status === "ready" && current === null;

  return (
    <ListRow
      icon={{ ios: "storefront", android: "storefront" }}
      label={current ? current.name : t("market.myShop.open")}
      hint={statusLabel ? `${t("market.myShop.title")} · ${statusLabel}` : t("market.myShop.openHint")}
      onPress={() => requireAccount(() => router.push((noShop ? "/my-shop/edit" : "/my-shop") as Href))}
    />
  );
}
