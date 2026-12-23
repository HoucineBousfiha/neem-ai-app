import Animated, { interpolate, type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useThemeColors } from "@/theme/colors";

/** Below the status bar, the canvas fades out over this many points. */
const FADE = 14;

/**
 * Behind the status bar of a page that scrolls under it: once the content moves, a canvas strip fades
 * in (solid under the clock, fading out just below), so text and photos never run under the time.
 */
export function StatusVeil({ scrollY }: { scrollY: SharedValue<number> }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const shown = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.get(), [0, 24], [0, 1], "clamp") }));
  const canvas = colors.canvas;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          position: "absolute",
          top: 0,
          start: 0,
          end: 0,
          height: insets.top + FADE,
          experimental_backgroundImage: `linear-gradient(180deg, ${canvas} 0%, ${canvas} ${Math.round((insets.top / (insets.top + FADE)) * 100)}%, ${canvas}00 100%)`,
        },
        shown,
      ]}
    />
  );
}
