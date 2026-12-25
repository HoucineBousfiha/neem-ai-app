import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { useColorScheme } from "nativewind";
import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View, type ViewProps } from "react-native";

import { useThemeColors } from "@/theme/colors";

// Native Liquid Glass (iOS 26+). Elsewhere the surface is a frosted translucent fill with the same rim.
const LIQUID_GLASS = Platform.OS === "ios" && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/** Small, repeated controls (chips, secondary buttons): a flat pale sage fill that holds on cards and on the canvas. */
export const GLASS_LITE = "border border-border bg-surface-muted";

type Props = ViewProps & {
  className?: string;
  /** Corner radius; 999 for capsules and circles. */
  radius?: number;
  /**
   * `canvas`: the plain card. `photo` is the cream glass that sits over the dark auth photo; `night` is smoky forest glass
   * over the dark paywall photo, for cream text (dark in every appearance, like the photo).
   */
  tone?: "canvas" | "photo" | "night";
  /** Soft lift under floating panels; off for glass that sits inside another surface. */
  elevated?: boolean;
};

// Reduce Transparency, read once for the whole app: every surface shares it, instead of each one
// asking the system when it mounts and drawing a second time with the answer. Skipped on web, which
// has no such setting (the server bundle imports this file too).
let reduceTransparency = false;
const reduceListeners = new Set<() => void>();
const setReduceTransparency = (value: boolean) => {
  if (value === reduceTransparency) return;
  reduceTransparency = value;
  reduceListeners.forEach((listener) => listener());
};
if (Platform.OS !== "web") {
  void AccessibilityInfo.isReduceTransparencyEnabled().then(setReduceTransparency);
  AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduceTransparency);
}
const subscribeReduce = (listener: () => void) => {
  reduceListeners.add(listener);
  return () => reduceListeners.delete(listener);
};

function useReduceTransparency() {
  return useSyncExternalStore(subscribeReduce, () => reduceTransparency);
}

/**
 * The app's panel. On the canvas (almost everywhere) it is a plain, solid card with a hairline
 * edge: calm, quick to draw, and easy to read. Only over photos (`photo`, `night`) is it glass, with
 * its tint, rim and sheen, so the picture stays present behind it.
 */
export function GlassSurface({ tone = "canvas", ...props }: Props) {
  return tone === "canvas" ? <Card {...props} /> : <Glass tone={tone} {...props} />;
}

function Card({ radius = 16, elevated = true, style, children, ...rest }: Omit<Props, "tone">) {
  const colors = useThemeColors();
  return (
    <View
      style={[
        { borderRadius: radius, backgroundColor: colors.marketCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge },
        elevated && { boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 3, color: colors.softShadow }] },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

function Glass({ radius = 24, tone, elevated = true, style, children, ...rest }: Props) {
  const colors = useThemeColors();
  const { colorScheme } = useColorScheme();
  const reduceTransparency = useReduceTransparency();
  const photo = tone === "photo";
  const night = tone === "night";
  const fill = { position: "absolute", inset: 0, borderRadius: radius } as const;

  return (
    <View
      style={[
        { borderRadius: radius },
        elevated && {
          boxShadow: [{ offsetX: 0, offsetY: 10, blurRadius: 28, spreadDistance: -10, color: night ? colors.glassNightShadow : colors.glassShadow }],
        },
        style,
      ]}
      {...rest}
    >
      {LIQUID_GLASS && !reduceTransparency ? (
        <GlassView
          pointerEvents="none"
          glassEffectStyle="regular"
          colorScheme={night || colorScheme === "dark" ? "dark" : "light"}
          tintColor={night ? colors.glassNightTint : photo ? colors.glassPhotoTint : colors.glassTint}
          style={fill}
        />
      ) : (
        <View
          pointerEvents="none"
          style={[
            fill,
            {
              backgroundColor: reduceTransparency
                ? night
                  ? colors.glassNightSolid
                  : colors.glassSolid
                : night
                  ? colors.glassNightFallback
                  : photo
                  ? colors.glassPhotoFallback
                  : colors.glassFallback,
            },
          ]}
        />
      )}
      {/* Rim and top-edge sheen: catches light like the edge of cut glass. */}
      <View
        pointerEvents="none"
        style={[
          fill,
          {
            borderWidth: StyleSheet.hairlineWidth * 2,
            borderColor: night ? colors.glassNightRim : colors.glassRim,
            experimental_backgroundImage: `linear-gradient(to bottom, ${night ? colors.glassNightSheen : colors.glassSheen} 0%, rgba(255, 255, 255, 0) 38%)`,
          },
        ]}
      />
      {children}
    </View>
  );
}
