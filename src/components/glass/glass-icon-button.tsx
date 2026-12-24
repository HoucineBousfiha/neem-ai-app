import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { I18nManager, Pressable } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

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
  tone = "canvas",
}: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  directional?: boolean;
  disabled?: boolean;
  /** For toggles (e.g. bookmark): announced to screen readers. */
  selected?: boolean;
  size?: number;
  /** `night`: smoky glass with a cream symbol, for dark photo backdrops (see GlassSurface). */
  tone?: "canvas" | "night";
}) {
  const colors = useThemeColors();
  const press = usePressScale(0.9);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
        <GlassSurface
          radius={size / 2}
          tone={tone}
          style={{
            width: size,
            height: size,
            alignItems: "center",
            justifyContent: "center",
            opacity: disabled ? 0.45 : 1,
          }}
        >
          <SymbolView
            name={icon}
            size={Math.round(size * 0.42)}
            weight="semibold"
            tintColor={selected ? colors.mark : tone === "night" ? colors.onPhoto : colors.heading}
            // Always a transform (never removed): taking it away sends null, which React Native
            // refuses, e.g. when a flow's back chevron turns into its close button in Arabic.
            style={{ transform: [{ scaleX: directional && I18nManager.isRTL ? -1 : 1 }] }}
          />
        </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}
