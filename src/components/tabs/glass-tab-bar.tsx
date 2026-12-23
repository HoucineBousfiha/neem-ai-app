import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useCartCount } from "@/lib/marketplace/cart";
import { useThemeColors } from "@/theme/colors";

import { ANDROID_BAR_HEIGHT, ANDROID_BAR_OFFSET } from "./tab-bar-space";

type TabIcon = { default: SymbolViewProps["name"]; selected: SymbolViewProps["name"] };

/** The marketplace's five places, in bar order (PLAN.md 7.2). Keep in step with the iOS native tabs. */
const TABS: Record<string, { label: "tabs.home" | "tabs.explore" | "tabs.simulate" | "tabs.cart" | "tabs.profile"; icon: TabIcon }> = {
  home: {
    label: "tabs.home",
    icon: { default: { ios: "house", android: "home" }, selected: { ios: "house.fill", android: "home" } },
  },
  explore: {
    label: "tabs.explore",
    icon: { default: { ios: "magnifyingglass", android: "search" }, selected: { ios: "magnifyingglass", android: "search" } },
  },
  simulate: {
    label: "tabs.simulate",
    icon: { default: { ios: "sparkles", android: "auto_awesome" }, selected: { ios: "sparkles", android: "auto_awesome" } },
  },
  cart: {
    label: "tabs.cart",
    icon: { default: { ios: "cart", android: "shopping_cart" }, selected: { ios: "cart.fill", android: "shopping_cart" } },
  },
  account: {
    label: "tabs.profile",
    icon: { default: { ios: "person", android: "person" }, selected: { ios: "person.fill", android: "person" } },
  },
};

/**
 * Floating glass tab bar for the JS tabs (Android): one capsule with the five places. The row
 * follows the layout direction, so Arabic reads it right to left. The Neem Plus button floats above
 * its end (NeemPlusButton, drawn by the tabs layout).
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  const cartCount = useCartCount();
  const focusedName = state.routes[state.index]?.name;
  const go = (name: string, key: string) => {
    const event = navigation.emit({ type: "tabPress", target: key, canPreventDefault: true });
    if (focusedName !== name && !event.defaultPrevented) navigation.navigate(name);
  };

  return (
    <View className="absolute px-4" style={{ start: 0, end: 0, bottom: insets.bottom + ANDROID_BAR_OFFSET }}>
      <GlassSurface radius={ANDROID_BAR_HEIGHT / 2} className="flex-row p-1.5" style={{ height: ANDROID_BAR_HEIGHT }}>
        {state.routes.map((route) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = focusedName === route.name;
          const tint = focused ? colors.mark : colors.foregroundMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={t(tab.label)}
              onPress={() => go(route.name, route.key)}
              className={`flex-1 items-center justify-center rounded-full ${focused ? "bg-accent/25 dark:bg-accent/40" : ""}`}
            >
              {({ pressed }) => (
                <View className="items-center" style={{ opacity: pressed ? 0.6 : 1 }}>
                  <View>
                    <SymbolView name={focused ? tab.icon.selected : tab.icon.default} size={21} weight={focused ? "semibold" : "regular"} tintColor={tint} />
                    {route.name === "cart" && cartCount > 0 && (
                      <View
                        className="absolute h-[16px] min-w-[16px] items-center justify-center rounded-full px-1"
                        style={{ top: -5, end: -9, backgroundColor: colors.danger }}
                      >
                        <Text maxFontSizeMultiplier={1} className="font-sans-semibold text-[10px] leading-[12px] text-white">
                          {cartCount > 99 ? "99+" : cartCount}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="mt-0.5 font-sans-medium text-[11px]" style={{ color: tint }}>
                    {t(tab.label)}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </GlassSurface>
    </View>
  );
}
