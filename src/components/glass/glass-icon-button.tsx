import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { I18nManager, Pressable } from "react-native";

import { useThemeColors } from "@/theme/colors";

import { GlassSurface } from "./glass-surface";

const SIZE = 40;

/** Round glass control with one symbol, e.g. the back chevron. `directional` mirrors the symbol in RTL. */
export function GlassIconButton({
  icon,
  label,
  onPress,
  directional = false,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  directional?: boolean;
}) {
  const colors = useThemeColors();

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress}>
      {({ pressed }) => (
        <GlassSurface
          radius={SIZE / 2}
          style={{
            width: SIZE,
            height: SIZE,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale: pressed ? 0.94 : 1 }],
          }}
        >
          <SymbolView
            name={icon}
            size={17}
            weight="semibold"
            tintColor={colors.heading}
            style={{ transform: directional && I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
          />
        </GlassSurface>
      )}
    </Pressable>
  );
}
