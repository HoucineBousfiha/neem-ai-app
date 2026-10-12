import { SymbolView } from "expo-symbols";
import { Text } from "react-native";

import { GlassSurface } from "@/components/glass/glass-surface";

import { useThemeColors } from "@/theme/colors";

/** The capsule that shows the current language; the menu around it differs per platform. */
export function LanguagePill({ label }: { label: string }) {
  const colors = useThemeColors();

  return (
    <GlassSurface radius={15} className="h-[30px] flex-row items-center gap-1.5 pe-3 ps-2.5">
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
    </GlassSurface>
  );
}
