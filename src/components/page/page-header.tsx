import type { ReactNode } from "react";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { I18nManager, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useThemeColors } from "@/theme/colors";

/** The header's row, under the status bar. */
export const PAGE_HEADER_HEIGHT = 50;

/** A plain symbol to tap in a header: 44 points to touch, no circle around it. */
export function HeaderButton({
  icon,
  label,
  onPress,
  directional = false,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  /** Mirrors the symbol in Arabic (back chevrons). */
  directional?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} className="h-11 w-11 items-center justify-center rounded-full active:opacity-50">
      <SymbolView name={icon} size={21} weight="medium" tintColor={colors.heading} style={{ transform: [{ scaleX: directional && I18nManager.isRTL ? -1 : 1 }] }} />
    </Pressable>
  );
}

export function HeaderBack({ label, onPress }: { label: string; onPress: () => void }) {
  return <HeaderButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={label} onPress={onPress} directional />;
}

/**
 * The one header of every page: Back at the start, the page's name in the middle, its action at the
 * end. Always in the same place and always visible, so people know where they are and how to leave.
 */
export function PageHeader({ title, middle, start, end }: { title: string; /** Someone rather than a name (a chat): fills the row from Back on. */ middle?: ReactNode; start?: ReactNode; end?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="bg-canvas" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-1 px-2" style={{ height: PAGE_HEADER_HEIGHT }}>
        {/* Equal sides keep the name centred, whatever stands at either end. */}
        <View className={middle ? "flex-row" : "min-w-11 flex-1 flex-row"}>{start}</View>
        {middle ?? (<Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-center font-sans-semibold text-[17px] text-heading">
          {title}
        </Text>)}
        <View className={middle ? "flex-row items-center" : "min-w-11 flex-1 flex-row items-center justify-end"}>{end}</View>
      </View>
    </View>
  );
}
