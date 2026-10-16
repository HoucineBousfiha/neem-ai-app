import { useUser } from "@clerk/expo";
import { type Href, router } from "expo-router";
import type { DrawerContentComponentProps } from "expo-router/drawer";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NeemMark } from "@/components/brand/neem-mark";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { UserAvatar } from "@/components/profile/user-avatar";
import { AppearancePicker } from "@/components/settings/appearance-picker";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useNotificationPermission } from "@/lib/notifications/push";
import { usePlus } from "@/lib/purchases";
import { displayFullName, isPrivateRelayEmail } from "@/lib/user-name";
import { useAccountLanguage } from "@/lib/use-account-language";
import { useAppearanceSetting } from "@/theme/appearance";
import { useThemeColors } from "@/theme/colors";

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
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const [appearance, setAppearance] = useAppearanceSetting();
  const language = useAccountLanguage();
  const notifications = useNotificationPermission();
  const isPro = usePlus();
  const colors = useThemeColors();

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
        </ListGroup>

        {/* Plus members have nothing to upgrade to. */}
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
            icon={{ ios: "bell", android: "notifications" }}
            label={t("menu.notifications")}
            hint={notifications.permission === "granted" ? t("menu.notificationsOn") : t("menu.notificationsOff")}
            onPress={notifications.permission === "unavailable" ? undefined : notifications.openSettings}
          />
        </ListGroup>

        <ListGroup title={t("menu.appearance")}>
          <View className="px-3.5 pb-3.5 pt-4">
            <AppearancePicker value={appearance} onChange={setAppearance} />
          </View>
        </ListGroup>

        {/* Pins log out to the bottom when the list is shorter than the screen. */}
        <View className="min-h-8 flex-1" />

        <LogOutButton />
      </ScrollView>
    </View>
  );
}
