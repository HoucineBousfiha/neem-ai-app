import { Drawer } from "expo-router/drawer";
import { useTranslation } from "react-i18next";
import { I18nManager, useWindowDimensions } from "react-native";

import { MenuPanel } from "@/components/menu/menu-panel";
import { useInboxRefresh } from "@/lib/notifications/inbox";
import { useThemeColors } from "@/theme/colors";

/**
 * Side menu around the main tabs. It slides in from the end (the menu button's side), pushes the
 * app aside and dims what stays visible; tapping the dimmed app closes it.
 */
export default function MainLayout() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  // The notification inbox's unread count, fresh while the app runs: the menu button's red light
  // and the menu's badge read it.
  useInboxRefresh();

  return (
    <Drawer
      drawerContent={(props) => <MenuPanel {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: "slide",
        // drawerPosition is physical: the end side is the right in LTR, the left in Arabic.
        drawerPosition: I18nManager.isRTL ? "left" : "right",
        drawerStyle: { width: Math.min(width * 0.84, 380), backgroundColor: colors.canvas },
        overlayColor: colors.drawerScrim,
        overlayAccessibilityLabel: t("menu.close"),
        // Opened from the menu button only, so swipes stay free for the screens (sliders, compares).
        swipeEnabled: false,
      }}
    >
      <Drawer.Screen name="(tabs)" />
    </Drawer>
  );
}
