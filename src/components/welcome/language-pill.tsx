import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

/** The capsule that shows the current language; the menu around it differs per platform. */
export function LanguagePill({ label }: { label: string }) {
  const colors = useThemeColors();

  return (
    <View className="h-[30px] flex-row items-center gap-1.5 rounded-full border border-accent/80 bg-highlight/40 pe-3 ps-2.5 dark:border-accent dark:bg-surface/70">
      <SymbolView
        name={{ ios: "globe", android: "language" }}
        weight="light"
        size={16}
        tintColor={colors.heading}
      />
      <Text className="font-sans-medium text-[14px] text-heading">{label}</Text>
      <SymbolView
        name={{ ios: "chevron.down", android: "keyboard_arrow_down" }}
        weight="semibold"
        size={10}
        tintColor={colors.heading}
      />
    </View>
  );
}
