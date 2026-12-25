import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useShownCartCount } from "@/lib/marketplace/cart-flight-count";
import { useThemeColors } from "@/theme/colors";

const BAR_HEIGHT = 56;

type TabIcon = { default: SymbolViewProps["name"]; selected: SymbolViewProps["name"] };

/** The marketplace's five places, in bar order (PLAN.md 7.2). Keep in step with the iOS native tabs. */
const TABS: Record<string, { label: "tabs.home" | "tabs.categories" | "tabs.simulate" | "tabs.cart" | "tabs.profile"; icon: TabIcon }> = {
  home: {
    label: "tabs.home",
    icon: { default: { ios: "house", android: "home" }, selected: { ios: "house.fill", android: "home" } },
  },
  explore: {
    label: "tabs.categories",
    icon: { default: { ios: "square.grid.2x2", android: "grid_view" }, selected: { ios: "square.grid.2x2.fill", android: "grid_view" } },
  },
  simulate: {
    label: "tabs.simulate",
    icon: { default: { ios: "sparkles", android: "auto_awesome" }, selected: { ios: "sparkles", android: "auto_awesome" } },
  },
  basket: {
    label: "tabs.cart",
    icon: { default: { ios: "cart", android: "shopping_cart" }, selected: { ios: "cart.fill", android: "shopping_cart" } },
  },
  account: {
    label: "tabs.profile",
    icon: { default: { ios: "person", android: "person" }, selected: { ios: "person.fill", android: "person" } },
  },
};

/**
 * The tab bar for the JS tabs (Android): five labelled places on a plain bar under the page, always
 * there. The row follows the layout direction, so Arabic reads it right to left.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const cart = useShownCartCount();

  const focusedName = state.routes[state.index]?.name;
  const go = (name: string, key: string) => {
    const event = navigation.emit({ type: "tabPress", target: key, canPreventDefault: true });
    if (focusedName !== name && !event.defaultPrevented) navigation.navigate(name);
  };

  return (
    <View
      accessibilityRole="tablist"
      className="flex-row"
      style={{ height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom, backgroundColor: colors.marketCard, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}
    >
      {state.routes.map((route) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = focusedName === route.name;
        const tint = focused ? colors.mark : colors.foregroundMuted;
        const badge = route.name === "basket" ? cart : 0;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={badge > 0 ? `${t(tab.label)}, ${badge}` : t(tab.label)}
            onPress={() => go(route.name, route.key)}
            className="flex-1 items-center justify-center active:opacity-60"
          >
            <View>
              <SymbolView name={focused ? tab.icon.selected : tab.icon.default} size={24} weight={focused ? "semibold" : "regular"} tintColor={tint} />
              {badge > 0 && (
                <View className="absolute -end-2.5 -top-1 h-[17px] min-w-[17px] items-center justify-center rounded-full px-1" style={{ backgroundColor: colors.danger }}>
                  <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[10px] leading-[13px] text-white">
                    {badge > 99 ? "99+" : badge}
                  </Text>
                </View>
              )}
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-left mt-0.5 font-sans-medium text-[11px]" style={{ color: tint }}>
              {t(tab.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
