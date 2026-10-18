import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { type DimensionValue, type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";

const SWEEP_MS = 1300;

// One clock per group, so every block of a skeleton shimmers in step (a single sweep of light).
const Clock = createContext<SharedValue<number> | null>(null);

/**
 * Wraps one skeleton (a card, a list): its blocks share one sweep. Screen readers hear `label`
 * ("Loading…") once instead of a run of empty shapes.
 */
export function SkeletonGroup({ children, label, className, style }: { children: ReactNode; label?: string; className?: string; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReducedMotion();
  const clock = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    clock.set(withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }), -1, false));
  }, [clock, reduceMotion]);

  return (
    <Clock.Provider value={clock}>
      <View
        accessible={!!label}
        accessibilityLabel={label}
        accessibilityState={{ busy: true }}
        importantForAccessibility={label ? "yes" : "no-hide-descendants"}
        className={className}
        style={style}
      >
        {children}
      </View>
    </Clock.Provider>
  );
}

/**
 * A placeholder in the shape of the content on its way: a soft sage block with a band of light
 * sweeping across it (still, with Reduce Motion). Use inside a SkeletonGroup; alone it runs its own sweep.
 */
export function Skeleton({
  width = "100%",
  height,
  radius = 10,
  className,
  style,
}: {
  width?: DimensionValue;
  height: DimensionValue;
  radius?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const shared = useContext(Clock);
  if (!shared) {
    return (
      <SkeletonGroup>
        <Skeleton width={width} height={height} radius={radius} className={className} style={style} />
      </SkeletonGroup>
    );
  }
  return <Block clock={shared} width={width} height={height} radius={radius} className={className} style={style} />;
}

function Block({
  clock,
  width,
  height,
  radius,
  className,
  style,
}: {
  clock: SharedValue<number>;
  width: DimensionValue;
  height: DimensionValue;
  radius: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const [blockWidth, setBlockWidth] = useState(0);
  const band = Math.max(blockWidth * 0.6, 60);

  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: -band + clock.get() * (blockWidth + band * 2) }],
  }));

  return (
    <View
      onLayout={(e) => setBlockWidth(e.nativeEvent.layout.width)}
      className={`overflow-hidden bg-accent/30 dark:bg-highlight ${className ?? ""}`}
      style={[{ width, height, borderRadius: radius }, style]}
    >
      {!reduceMotion && blockWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: band,
              experimental_backgroundImage: `linear-gradient(90deg, transparent 0%, ${colors.glassSheen} 50%, transparent 100%)`,
            },
            sweep,
          ]}
        />
      )}
    </View>
  );
}

/** Lines of text still loading: full-width lines with a shorter last one. */
export function SkeletonText({ lines = 2, lineHeight = 12, gap = 8, lastWidth = "60%" }: { lines?: number; lineHeight?: number; gap?: number; lastWidth?: DimensionValue }) {
  return (
    <View style={{ gap }}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={lineHeight} radius={lineHeight / 2} width={i === lines - 1 && lines > 1 ? lastWidth : "100%"} />
      ))}
    </View>
  );
}

/**
 * Busy without a spinner: three small dots breathing in turn, for a short wait shown in place
 * (a step in progress, an action finishing). `color` defaults to the brand mark.
 */
export function PulseDots({ color, size = 6 }: { color?: string; size?: number }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const clock = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    clock.set(withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1, false));
  }, [clock, reduceMotion]);

  return (
    <View className="flex-row items-center" style={{ gap: size * 0.7 }} accessibilityState={{ busy: true }}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} clock={clock} size={size} color={color ?? colors.mark} still={reduceMotion} />
      ))}
    </View>
  );
}

function Dot({ index, clock, size, color, still }: { index: number; clock: SharedValue<number>; size: number; color: string; still: boolean }) {
  const style = useAnimatedStyle(() => {
    if (still) return { opacity: 0.7 };
    // Each dot peaks a third of a cycle after the one before it.
    const phase = (clock.get() - index / 3 + 1) % 1;
    const wave = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
    return { opacity: 0.3 + wave * 0.7, transform: [{ scale: 0.8 + wave * 0.3 }] };
  });
  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]} />;
}
