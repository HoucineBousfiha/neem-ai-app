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
  disabled = false,
  selected,
  size = SIZE,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  directional?: boolean;
  disabled?: boolean;
  /** For toggles (e.g. bookmark): announced to screen readers. */
  selected?: boolean;
  size?: number;
}) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
    >
      {({ pressed }) => (
        <GlassSurface
          radius={size / 2}
          style={{
            width: size,
            height: size,
            alignItems: "center",
            justifyContent: "center",
            opacity: disabled ? 0.45 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          }}
        >
          <SymbolView
            name={icon}
            size={Math.round(size * 0.42)}
            weight="semibold"
            tintColor={selected ? colors.mark : colors.heading}
            style={{ transform: directional && I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
          />
        </GlassSurface>
      )}
    </Pressable>
  );
}
