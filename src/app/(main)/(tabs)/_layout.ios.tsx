import { NativeTabs } from "expo-router/unstable-native-tabs";
import type { SFSymbol } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, View } from "react-native";

import { NeemPlusButton } from "@/components/tabs/neem-plus-button";
import { useThemeColors } from "@/theme/colors";

// Home opens first in every language, whatever the tabs' order on screen.
export const unstable_settings = { initialRouteName: "home" };

type Tab = {
  name: string;
  label: "tabs.home" | "tabs.explore" | "tabs.simulate" | "tabs.profile";
  icon: SFSymbol | { default: SFSymbol; selected: SFSymbol };
};

const TABS: Tab[] = [
  { name: "home", label: "tabs.home", icon: { default: "house", selected: "house.fill" } },
  { name: "explore", label: "tabs.explore", icon: "magnifyingglass" },
  { name: "simulate", label: "tabs.simulate", icon: "sparkles" },
  { name: "account", label: "tabs.profile", icon: { default: "person", selected: "person.fill" } },
];

/**
 * Main tabs on iOS: the native Liquid Glass tab bar with the marketplace's places (PLAN.md 7.2):
 * Home, Explore, Simulate and Profile. The cart is a focused page of its own, without the tab bar,
 * opened from the cart button in the shopping pages' headers (CartButton). Neem Plus, the
 * assistant, floats apart as a round glass button just above the bar's end. Keep in step with the Android layout (_layout.tsx).
 *
 * The native bar always lays its items out left to right (it ignores the app's own right-to-left
 * switch), so in Arabic the tabs are listed in reverse: Home sits at the right edge, where an
 * Arabic reader starts.
 *
 * On iOS 26+ the bar shrinks while the buyer scrolls down and comes back on the way up (each tab's
 * main scroll view sits in a TabScrollMarker so the bar knows which scroll to follow).
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const tabs = I18nManager.isRTL ? [...TABS].reverse() : TABS;

  return (
    <View className="flex-1">
      <NativeTabs tintColor={colors.mark} minimizeBehavior="onScrollDown">
        {tabs.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            <NativeTabs.Trigger.Icon sf={tab.icon} />
            <NativeTabs.Trigger.Label>{t(tab.label)}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
      <NeemPlusButton />
    </View>
  );
}
