import { useUser } from "@clerk/expo";
import Constants from "expo-constants";
import { router } from "expo-router";
import type { DrawerContentComponentProps } from "expo-router/drawer";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand-lockup";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { UserAvatar } from "@/components/profile/user-avatar";

import { ListGroup, ListRow } from "./list-group";
import { LogOutButton } from "./log-out-button";

const VERSION = Constants.expoConfig?.version;

/**
 * Side menu content: the Neem brand, then the account, preferences and help, grouped, with log
 * out and the app version at the bottom. Rows close the menu and push their page over the app.
 */
export function MenuPanel({ navigation }: DrawerContentComponentProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user } = useUser();

  const name = user?.fullName || user?.firstName;
  const open = (href: "/profile" | "/settings" | "/face-model") => {
    navigation.closeDrawer();
    router.push(href);
  };

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView
        contentContainerClassName="flex-grow px-5"
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand at the top with the close button; the menu title sits under it. */}
        <View className="flex-row items-center justify-between ps-1">
          <BrandLockup />
          <GlassIconButton
            icon={{ ios: "xmark", android: "close" }}
            label={t("menu.close")}
            size={40}
            onPress={() => navigation.closeDrawer()}
          />
        </View>

        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          className="mt-8 ps-2 text-left font-display text-[30px] leading-[38px] text-heading"
        >
          {t("menu.title")}
        </Text>

        <ListGroup title={t("menu.account")}>
          <ListRow
            leading={
              <GlassSurface radius={23} elevated={false} style={{ padding: 2 }}>
                <UserAvatar size={42} />
              </GlassSurface>
            }
            label={name || t("menu.profile")}
            hint={t("menu.profileHint")}
            onPress={() => open("/profile")}
          />
        </ListGroup>

        <ListGroup title={t("menu.preferences")}>
          <ListRow
            icon={{ ios: "face.smiling", android: "face" }}
            label={t("menu.faceModel")}
            hint={t("menu.faceModelHint")}
            onPress={() => open("/face-model")}
          />
          <ListRow
            icon={{ ios: "gearshape", android: "settings" }}
            label={t("menu.settings")}
            hint={t("menu.settingsHint")}
            onPress={() => open("/settings")}
          />
        </ListGroup>

        <ListGroup title={t("menu.help")}>
          <ListRow
            icon={{ ios: "questionmark.circle", android: "help" }}
            label={t("menu.helpCenter")}
            soon
            soonLabel={t("menu.soon")}
          />
          <ListRow
            icon={{ ios: "lock.shield", android: "shield" }}
            label={t("menu.privacy")}
            soon
            soonLabel={t("menu.soon")}
          />
        </ListGroup>

        {/* Pins log out and the version to the bottom when the list is shorter than the screen. */}
        <View className="min-h-8 flex-1" />

        <LogOutButton />
        {VERSION && (
          <Text maxFontSizeMultiplier={1.3} className="mt-4 text-center font-sans text-[13px] text-foreground-muted">
            {`Neem · ${t("menu.version", { version: VERSION })}`}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
