import { router } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useTranslation } from "react-i18next";

import { useThemeColors } from "@/theme/colors";

/**
 * Main tabs on iOS: native Liquid Glass tab bar with Home, Scan in the middle, and History.
 * Scan is an action rather than a place: tapping it keeps the current tab and slides the camera up.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <NativeTabs tintColor={colors.mark} minimizeBehavior="never">
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} />
        <NativeTabs.Trigger.Label>{t("tabs.home")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* `disabled` only stops the native selection: the tab looks normal and still reports the press. */}
      <NativeTabs.Trigger name="scan" disabled listeners={{ tabPress: () => router.push("/scan-product") }}>
        <NativeTabs.Trigger.Icon sf="barcode.viewfinder" />
        <NativeTabs.Trigger.Label>{t("tabs.scan")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Icon sf="clock.arrow.circlepath" />
        <NativeTabs.Trigger.Label>{t("tabs.history")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
