import { useUser } from "@clerk/expo";
import { type Href, router } from "expo-router";
import { type DrawerContentComponentProps, useDrawerStatus } from "expo-router/drawer";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NeemMark } from "@/components/brand/neem-mark";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { Cascade } from "@/components/motion/cascade";
import { SimulationAllowanceMeter } from "@/components/profile/simulation-allowance-meter";
import { UserAvatar } from "@/components/profile/user-avatar";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { PrimaryButton } from "@/components/welcome/primary-button";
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

import { AboutMenu } from "./about-menu";
import { LanguageSelect } from "./language-select";
import { ListGroup, ListRow } from "./list-group";
import { LogOutButton } from "./log-out-button";

/**
 * Side menu content: the account and an upgrade card, then the user's skin setup, app preferences
 * (language, appearance) inline, and log out. The "i" button holds the version, legal pages and
 * support. Rows that lead somewhere close the menu and push their page over the app.
 */
export function MenuPanel({ navigation }: DrawerContentComponentProps) {
  // Each time the drawer opens, its blocks cascade in again (re-keyed by the number of opens).
  const drawerOpen = useDrawerStatus() === "open";
  const [opens, setOpens] = useState(0);
  const [wasOpen, setWasOpen] = useState(drawerOpen);
  if (drawerOpen !== wasOpen) {
    setWasOpen(drawerOpen);
    if (drawerOpen) setOpens((n) => n + 1);
  }
  const motion = useMotion();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const [appearance, setAppearance] = useAppearanceSetting();
  const language = useAccountLanguage();
  const notifications = useNotificationPermission();
  // The inbox's unread count (kept fresh by the main layout), and again each time the menu opens.
  const inbox = useInbox();
  const { reload: reloadInbox } = inbox;
  useEffect(() => {
    if (drawerOpen) void reloadInbox();
  }, [drawerOpen, reloadInbox]);
  const isPro = usePlus();
  const colors = useThemeColors();
  // Loaded again each time the menu opens.
  const allowance = useSimulationAllowance(isPro, opens);

  // A real name, else a readable email; Apple relay addresses are left out.
  const email = user?.primaryEmailAddress?.emailAddress;
  const name = displayFullName(user) ?? (email && !isPrivateRelayEmail(email) ? email : null);
  const open = (href: Href) => {
    navigation.closeDrawer();
    router.navigate(href);
  };

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        contentContainerClassName="flex-grow px-5"
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Cascade key={`blocks-${opens}`} delay={60} step={60}>
          {/* Close at the start, the title in the middle, the about menu at the end. */}
          <View className="flex-row items-center justify-between">
            <GlassIconButton
              icon={{ ios: "xmark", android: "close" }}
              label={t("menu.close")}
              size={40}
              onPress={() => navigation.closeDrawer()}
            />
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.2}
              className="font-display text-[22px] leading-[28px] text-heading"
            >
              {t("menu.title")}
            </Text>
            <AboutMenu />
          </View>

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
            {/* The notification inbox, with how many are unread. */}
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
              {/* A large, faint Plus symbol bleeding off the top corner (the end side, so it stays
                  clear of the text in RTL), clipped to the card. */}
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
              <Text
                maxFontSizeMultiplier={1.2}
                className="mt-3 text-left font-display text-[22px] leading-[28px] text-heading"
              >
                {t("menu.upgradeTitle")}
              </Text>
              <Text
                maxFontSizeMultiplier={1.3}
                className="mb-4 mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted"
              >
                {t("menu.upgradeBody")}
              </Text>
              <PrimaryButton compact label={t("menu.upgrade")} onPress={() => open("/paywall")} />
            </GlassSurface>
          )}

          <ListGroup title={t("menu.yourSkin")}>
            <ListRow
              icon={{ ios: "face.smiling", android: "face" }}
              label={t("menu.faceModel")}
              hint={t("menu.faceModelHint")}
              onPress={() => open("/face-model")}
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

          <ListGroup title={t("menu.app")}>
            <ListRow
              icon={{ ios: "globe", android: "language" }}
              label={t("menu.language")}
              control={
                <LanguageSelect
                  value={language.language}
                  disabled={language.busy}
                  onChange={(next) => void language.change(next)}
                />
              }
            />
            {/* Routine reminders: shows whether they can reach this phone; opens the system settings. */}
            <ListRow
              icon={{ ios: "bell.badge", android: "notifications_active" }}
              label={t("menu.notificationSettings")}
              hint={notifications.permission === "granted" ? t("menu.notificationsOn") : t("menu.notificationsOff")}
              onPress={notifications.permission === "unavailable" ? undefined : notifications.openSettings}
            />
          </ListGroup>

          <ListGroup title={t("menu.appearance")}>
            <View className="px-3.5 pb-3.5 pt-4">
              <AppearancePicker value={appearance} onChange={setAppearance} />
            </View>
          </ListGroup>

          <ListGroup title={t("menu.support")}>
            <ListRow
              icon={{ ios: "questionmark.circle", android: "help" }}
              label={t("menu.helpSupport")}
              hint={t("menu.helpSupportHint")}
              onPress={() => openLegalPage("support")}
            />
            <ListRow
              icon={{ ios: "exclamationmark.bubble", android: "feedback" }}
              label={t("menu.reportProblem")}
              hint={t("menu.reportProblemHint")}
              onPress={() => open("/report-problem")}
            />
            {reviewUrl && (
              <ListRow icon={{ ios: "star", android: "star" }} label={t("menu.rate")} hint={t("menu.rateHint")} onPress={rateApp} />
            )}
            <ListRow
              icon={{ ios: "square.and.arrow.up", android: "share" }}
              label={t("menu.share")}
              hint={t("menu.shareHint")}
              onPress={() => void shareApp(t("menu.shareMessage"))}
            />
          </ListGroup>

          <ListGroup title={t("menu.privacyLegal")}>
            <ListRow
              icon={{ ios: "hand.raised", android: "privacy_tip" }}
              label={t("menu.privacyCenter")}
              hint={t("menu.privacyCenterHint")}
              onPress={() => open("/privacy-center")}
            />
            <ListRow icon={{ ios: "lock.shield", android: "shield" }} label={t("menu.privacyPolicy")} onPress={() => openLegalPage("privacy")} />
            <ListRow icon={{ ios: "doc.text", android: "description" }} label={t("menu.terms")} onPress={() => openLegalPage("terms")} />
          </ListGroup>
        </Cascade>

        {/* Pins log out to the bottom when the list is shorter than the screen. */}
        <View className="min-h-8 flex-1" />

        <Animated.View key={`log-out-${opens}`} entering={motion.rise(420)}>
          <LogOutButton />
          <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-sans text-[12px] text-foreground-muted">
            {`Neem · ${t("menu.version", { version: appVersion })}`}
          </Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}
