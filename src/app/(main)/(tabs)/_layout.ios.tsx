import { router } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { FloatingScanButton } from "@/components/tabs/scan-button";
import { useIsFree } from "@/lib/purchases";
import { useThemeColors } from "@/theme/colors";

/**
 * Main tabs on iOS: native Liquid Glass tab bar with Home, Assistant and History. Scan is an action rather than a place, so it floats
 * apart, a round glass button just above the bar's end: it keeps the current tab and slides the camera up.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const free = useIsFree();

  return (
    <View className="flex-1">
      <NativeTabs tintColor={colors.mark} minimizeBehavior="never">
        <NativeTabs.Trigger name="home">
          <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} />
          <NativeTabs.Trigger.Label>{t("tabs.home")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        {/* Neem Free: the tab opens the paywall instead (`disabled` keeps the current tab, the press still reports). */}
        <NativeTabs.Trigger name="assistant" disabled={free} listeners={free ? { tabPress: () => router.push("/paywall") } : undefined}>
          {/* A leaf, like the Neem leaf the assistant wears. */}
          <NativeTabs.Trigger.Icon sf={{ default: "leaf", selected: "leaf.fill" }} />
          <NativeTabs.Trigger.Label>{t("tabs.assistant")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="history">
          <NativeTabs.Trigger.Icon sf="clock.arrow.circlepath" />
          <NativeTabs.Trigger.Label>{t("tabs.history")}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        {/* The Scan tab's route stays (Android's glass bar uses it); on iOS the floating button replaces it. */}
        <NativeTabs.Trigger name="scan" hidden />
      </NativeTabs>
      <FloatingScanButton />
    </View>
  );
}
