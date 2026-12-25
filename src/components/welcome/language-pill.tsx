import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";

import { useThemeColors } from "@/theme/colors";

const PILL = "h-[30px] flex-row items-center gap-1.5 pe-3 ps-2.5";

/**
 * The capsule that shows the current language; the menu around it differs per platform.
 * `lite` is for pills inside another glass card (no glass on glass).
 */
export function LanguagePill({ label, lite = false }: { label: string; lite?: boolean }) {
  const colors = useThemeColors();

  const content = (
    <>
      <SymbolView
        name={{ ios: "globe", android: "language" }}
        weight="light"
        size={16}
        tintColor={colors.heading}
      />
      <Text className="text-left font-sans-medium text-[14px] text-heading">{label}</Text>
      <SymbolView
        name={{ ios: "chevron.down", android: "keyboard_arrow_down" }}
        weight="semibold"
        size={10}
        tintColor={colors.heading}
      />
    </>
  );

  return lite ? (
    <View className={`${PILL} rounded-full ${GLASS_LITE}`}>{content}</View>
  ) : (
    <GlassSurface radius={15} className={PILL}>
      {content}
    </GlassSurface>
  );
}
