import { type ReactNode, useEffect } from "react";
import { I18nManager, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

/**
 * Circular progress, filling clockwise from the top (counter-clockwise in Arabic). Drawn with Views:
 * two clipped half rings, each turned by its share of the progress. The fill eases to each new
 * value (and in from empty when it appears); with Reduce Motion it jumps.
 */
export function ProgressRing({
  size,
  stroke,
  progress,
  color,
  trackColor,
  children,
}: {
  size: number;
  stroke: number;
  /** 0…1 */
  progress: number;
  color: string;
  trackColor: string;
  children?: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const target = Math.min(1, Math.max(0, progress));
  const value = useSharedValue(reduceMotion ? target : 0);

  useEffect(() => {
    value.value = reduceMotion ? target : withTiming(target, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [target, reduceMotion, value]);

  const half = size / 2;
  // Each half ring is a full circle whose border covers one side, turned into view by its clip.
  // Top + left borders turned -45° give the left semicircle; bottom + right the right one.
  const arc = (side: "left" | "right") =>
    ({
      position: "absolute",
      width: size,
      height: size,
      borderRadius: half,
      borderWidth: stroke,
      borderColor: "transparent",
      ...(side === "left"
        ? { borderTopColor: color, borderLeftColor: color }
        : { borderBottomColor: color, borderRightColor: color }),
    }) as const;

  // First half of the progress shows in the right half of the ring, the second in the left.
  const firstStyle = useAnimatedStyle(() => ({
    opacity: value.value > 0.001 ? 1 : 0,
    transform: [{ rotate: `${-45 + Math.min(value.value, 0.5) * 360}deg` }],
  }));
  const secondStyle = useAnimatedStyle(() => ({
    opacity: value.value > 0.5 ? 1 : 0,
    transform: [{ rotate: `${-45 + Math.max(value.value - 0.5, 0) * 360}deg` }],
  }));

  return (
    // Mirrored in Arabic, so the ring fills from the top towards the reading direction.
    <View style={{ width: size, height: size, transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}>
      <View
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: half,
          borderWidth: stroke,
          borderColor: trackColor,
        }}
      />
      {/* Physical left/right on purpose: the whole ring is mirrored above for Arabic. */}
      <View style={{ position: "absolute", left: half, top: 0, width: half, height: size, overflow: "hidden" }}>
        <Animated.View style={[arc("left"), { left: -half }, firstStyle]} />
      </View>
      <View style={{ position: "absolute", left: 0, top: 0, width: half, height: size, overflow: "hidden" }}>
        <Animated.View style={[arc("right"), { left: 0 }, secondStyle]} />
      </View>
      <View
        style={{
          position: "absolute",
          inset: 0,
          alignItems: "center",
          justifyContent: "center",
          transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined,
        }}
      >
        {children}
      </View>
    </View>
  );
}
