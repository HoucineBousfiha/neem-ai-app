import { useUser } from "@clerk/expo";
import { useNavigation } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { ProfileButton } from "@/components/profile/profile-button";

/**
 * Top row of the main tabs: the avatar (opens the profile page) with a greeting at the start,
 * and the menu button at the end. Rows follow the layout direction, so Arabic mirrors it.
 */
export function TabHeader() {
  const { t } = useTranslation();
  const { user } = useUser();
  const navigation = useNavigation();

  const name = user?.firstName || user?.fullName || user?.primaryEmailAddress?.emailAddress.split("@")[0];

  return (
    <View className="flex-row items-center gap-3">
      <ProfileButton />
      <View className="flex-1">
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          className="text-left font-display text-[20px] leading-[26px] text-heading"
        >
          {name ? t("home.greeting", { name }) : t("home.greetingNoName")}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
          {t("home.subtitle")}
        </Text>
      </View>
      <GlassIconButton
        icon={{ ios: "line.3.horizontal", android: "menu" }}
        label={t("menu.open")}
        size={44}
        // Bubbles up to the side menu around the tabs (DrawerActions.openDrawer() isn't exported).
        onPress={() => navigation.dispatch({ type: "OPEN_DRAWER" })}
      />
    </View>
  );
}
