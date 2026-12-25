import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

export type IconGridItem = { key: string; icon: SymbolViewProps["name"]; label: string; badge?: number; onPress: () => void };

/** A row of four shortcuts, each an icon over its name, with a count where something waits. */
export function IconGrid({ items }: { items: IconGridItem[] }) {
  const colors = useThemeColors();
  return (
    <View className="flex-row px-1 py-2">
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
          onPress={item.onPress}
          className="min-h-[68px] flex-1 items-center gap-1.5 px-0.5 pt-2 active:opacity-50"
        >
          <View>
            <SymbolView name={item.icon} size={25} tintColor={colors.heading} />
            {!!item.badge && (
              <View className="absolute -end-2.5 -top-1.5 h-[17px] min-w-[17px] items-center justify-center rounded-full px-1" style={{ backgroundColor: colors.danger }}>
                <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[10px] leading-[13px] text-white">
                  {item.badge > 99 ? "99+" : item.badge}
                </Text>
              </View>
            )}
          </View>
          <Text numberOfLines={2} maxFontSizeMultiplier={1.15} className="text-center font-sans text-[12px] leading-[15px] text-foreground">
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
