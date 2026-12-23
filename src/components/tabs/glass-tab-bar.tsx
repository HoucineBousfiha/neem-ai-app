import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass/glass-surface";
import { tabBarAway } from "@/lib/tab-bar-scroll";
import { useThemeColors } from "@/theme/colors";

import { ANDROID_BAR_HEIGHT, ANDROID_BAR_OFFSET } from "./tab-bar-space";

type TabIcon = { default: SymbolViewProps["name"]; selected: SymbolViewProps["name"] };

/** The marketplace's four places, in bar order (PLAN.md 7.2). Keep in step with the iOS native tabs. */
const TABS: Record<string, { label: "tabs.home" | "tabs.explore" | "tabs.simulate" | "tabs.profile"; icon: TabIcon }> = {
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
  account: {
    label: "tabs.profile",
    icon: { default: { ios: "person", android: "person" }, selected: { ios: "person.fill", android: "person" } },
  },
};

/**
 * Floating glass tab bar for the JS tabs (Android): one capsule with the four places (the cart is a
 * page of its own, opened from the shopping pages' headers). The row
 * follows the layout direction, so Arabic reads it right to left. The Neem Plus button floats above
 * its end (NeemPlusButton, drawn by the tabs layout).
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  // Steps aside (slides down, out of sight) while the buyer reads down a tab; back on the way up.
  const away = useAnimatedStyle(() => ({
    opacity: 1 - tabBarAway.get() * 0.6,
    transform: [{ translateY: tabBarAway.get() * (insets.bottom + ANDROID_BAR_OFFSET + ANDROID_BAR_HEIGHT + 8) }],
  }));

  const focusedName = state.routes[state.index]?.name;
  const go = (name: string, key: string) => {
    const event = navigation.emit({ type: "tabPress", target: key, canPreventDefault: true });
    if (focusedName !== name && !event.defaultPrevented) navigation.navigate(name);
  };

  return (
    <Animated.View style={[{ position: "absolute", paddingHorizontal: 16, start: 0, end: 0, bottom: insets.bottom + ANDROID_BAR_OFFSET }, away]}>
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
    </Animated.View>
  );
}
