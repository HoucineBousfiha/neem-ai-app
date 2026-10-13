import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";

const BAR_HEIGHT = 60;

type TabIcon = { default: SymbolViewProps["name"]; selected: SymbolViewProps["name"] };

const TABS: Record<string, { label: "tabs.home" | "tabs.scan" | "tabs.history"; icon: TabIcon }> = {
  home: {
    label: "tabs.home",
    icon: { default: { ios: "house", android: "home" }, selected: { ios: "house.fill", android: "home" } },
  },
  scan: {
    label: "tabs.scan",
    icon: {
      default: { ios: "barcode.viewfinder", android: "barcode_scanner" },
      selected: { ios: "barcode.viewfinder", android: "barcode_scanner" },
    },
  },
  history: {
    label: "tabs.history",
    icon: {
      default: { ios: "clock.arrow.circlepath", android: "history" },
      selected: { ios: "clock.arrow.circlepath", android: "history" },
    },
  },
};

/**
 * Floating glass tab bar for the JS tabs (Android): one capsule with Home, Scan in the middle,
 * and History. The row follows the layout direction, so Arabic reads it right to left.
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  const focusedName = state.routes[state.index]?.name;
  const go = (name: string, key: string) => {
    const event = navigation.emit({ type: "tabPress", target: key, canPreventDefault: true });
    if (focusedName !== name && !event.defaultPrevented) navigation.navigate(name);
  };

  return (
    <View className="absolute px-4" style={{ start: 0, end: 0, bottom: insets.bottom + 12 }}>
      <GlassSurface radius={BAR_HEIGHT / 2} className="flex-row p-1.5" style={{ height: BAR_HEIGHT }}>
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
                  <SymbolView
                    name={focused ? tab.icon.selected : tab.icon.default}
                    size={21}
                    weight={focused ? "semibold" : "regular"}
                    tintColor={tint}
                  />
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.1}
                    className="mt-0.5 font-sans-medium text-[11px]"
                    style={{ color: tint }}
                  >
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
