import { NativeTabs } from "expo-router/unstable-native-tabs";
import type { SFSymbol } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, View } from "react-native";

import { CartTabTarget } from "@/components/tabs/cart-tab-target";
import { useShownCartCount } from "@/lib/marketplace/cart-flight-count";
import { useThemeColors } from "@/theme/colors";

// For direct links. A plain launch opens Home through the parent layout, since native tabs ignore this.
export const unstable_settings = { initialRouteName: "home" };

type Tab = {
  name: string;
  label: "tabs.home" | "tabs.categories" | "tabs.simulate" | "tabs.cart" | "tabs.profile";
  icon: SFSymbol | { default: SFSymbol; selected: SFSymbol };
};

const TABS: Tab[] = [
  { name: "home", label: "tabs.home", icon: { default: "house", selected: "house.fill" } },
  { name: "explore", label: "tabs.categories", icon: { default: "square.grid.2x2", selected: "square.grid.2x2.fill" } },
  { name: "simulate", label: "tabs.simulate", icon: "sparkles" },
  { name: "basket", label: "tabs.cart", icon: { default: "cart", selected: "cart.fill" } },
  { name: "account", label: "tabs.profile", icon: { default: "person", selected: "person.fill" } },
];

/**
 * Main tabs on iOS, as every marketplace has them (PLAN.md 7.2): Home, Categories, Simulate, Cart
 * and Profile in the system's tab bar. The bar never shrinks or moves, so each place is always where
 * the thumb left it, and nothing floats over the page. Keep in step with Android (_layout.tsx).
 *
 * The native bar always lays its items out left to right (it ignores the app's own right-to-left
 * switch), so in Arabic the tabs are listed in reverse: Home sits at the right edge, where an
 * Arabic reader starts.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const cart = useShownCartCount();
  const tabs = I18nManager.isRTL ? [...TABS].reverse() : TABS;

  return (
    <View className="flex-1">
      <NativeTabs tintColor={colors.mark} badgeBackgroundColor={colors.danger} minimizeBehavior="never">
        {tabs.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            <NativeTabs.Trigger.Icon sf={tab.icon} />
            <NativeTabs.Trigger.Label>{t(tab.label)}</NativeTabs.Trigger.Label>
            {/* `hidden` only counts without a value: with one, an empty cart would show a "0". */}
            {tab.name === "basket" && (cart > 0 ? <NativeTabs.Trigger.Badge>{cart > 99 ? "99+" : String(cart)}</NativeTabs.Trigger.Badge> : <NativeTabs.Trigger.Badge hidden />)}
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
      <CartTabTarget />
    </View>
  );
}
