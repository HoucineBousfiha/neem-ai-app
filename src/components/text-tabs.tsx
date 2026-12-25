import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { selectionHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

/**
 * Plain word tabs with a line under the chosen one, scrolling sideways when they don't fit. For
 * switching what a list shows in place (Home's products, order statuses): nothing is opened, so
 * there is nothing to come back from.
 */
export function TextTabs<T extends string>({
  tabs,
  value,
  onChange,
  clear = false,
}: {
  tabs: readonly { value: T; label: string; count?: number; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  /** No background of its own, over a page with a picture behind it. */
  clear?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <View className={clear ? undefined : "bg-canvas"} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerClassName="px-2">
        {tabs.map((tab) => {
          const active = tab.value === value;
          return (
            <Pressable
              key={tab.value}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (active) return;
                selectionHaptic();
                onChange(tab.value);
              }}
              className="h-11 flex-row items-center gap-1 px-3 active:opacity-60"
            >
              {tab.icon}
              <Text maxFontSizeMultiplier={1.2} className={`text-left text-[15px] ${active ? "font-sans-semibold text-heading" : "font-sans-medium text-foreground-muted"}`}>
                {tab.label}
                {tab.count ? ` (${tab.count})` : ""}
              </Text>
              <View className="absolute bottom-0 end-3 start-3 h-[3px] rounded-full" style={{ backgroundColor: active ? colors.brand : "transparent" }} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
