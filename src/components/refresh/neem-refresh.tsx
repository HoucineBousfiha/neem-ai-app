import { useCallback, useEffect, useId, useState } from "react";
import { Platform, RefreshControl } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedProps,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { keyframes, phase, WAVE } from "@/components/brand/neem-loader";
import { MARK_SMALL } from "@/components/brand/neem-mark-paths";
import { refreshHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

const AnimatedPath = Animated.createAnimatedComponent(Path);

// How far a pull goes before the mark is fully lit (about where iOS starts the refresh).
const TRIGGER = 96;
// The refresh shows for at least this long, so the mark's wave is seen even when the reload is quick.
const MIN_MS = 900;
const MARK_SIZE = 30;
// The parts light up in the order the launch splash builds the mark.
const ORDER = ["big", "lower", "upper", "dropper", "pump", "crescent"] as const;

/**
 * Pull to refresh with the Neem mark. The native RefreshControl keeps the gesture (its pull
 * distance, and holding the page down while it reloads); on iOS its spinner is hidden and
 * `PullIndicator` draws the mark in the space the pull opens. Android has no overscroll to draw
 * into, so there the native spinner shows in the brand colors. Either way the phone taps once
 * when the refresh starts.
 *
 * `onScroll` keeps `pull` up to date; a screen with its own scroll handler sets `pull` itself.
 */
export function useNeemRefresh(onRefresh?: () => Promise<unknown>) {
  const colors = useThemeColors();
  const pull = useSharedValue(0);
  const [refreshing, setRefreshing] = useState(false);

  const run = useCallback(async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    refreshHaptic();
    const started = Date.now();
    try {
      await onRefresh();
    } catch (err) {
      console.warn("Refreshing failed:", err);
    }
    const left = MIN_MS - (Date.now() - started);
    if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
    setRefreshing(false);
  }, [onRefresh]);

  const onScroll = useAnimatedScrollHandler((event) => {
    pull.value = Math.max(0, -event.contentOffset.y);
  });

  const refreshControl = onRefresh ? (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => void run()}
      // Not "transparent", which iOS reads as no color (its default gray spinner): all but invisible.
      tintColor="rgba(255, 255, 255, 0.01)"
      colors={[colors.brand]}
      progressBackgroundColor={colors.canvas}
    />
  ) : undefined;

  return { pull, refreshing, onScroll, refreshControl };
}

/**
 * The Neem mark in the space a pull opens, placed in the scroll content with its middle at
 * `center` (content y at rest). It drifts down at half the pull's speed, so it stays in the middle
 * of the gap; its parts light up as the pull grows, and the loader's wave runs through them while
 * the page reloads. iOS only (see useNeemRefresh). Decorative: the native control announces it.
 */
export function PullIndicator({ pull, refreshing, center }: { pull: SharedValue<number>; refreshing: boolean; center: number }) {
  const active = useSharedValue(refreshing ? 1 : 0);
  useEffect(() => {
    active.set(refreshing ? 1 : 0);
  }, [active, refreshing]);

  const style = useAnimatedStyle(() => {
    const p = pull.value;
    const grown = active.value ? 1 : interpolate(p, [0, TRIGGER], [0.55, 1], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p, [8, 40], [0, 1], Extrapolation.CLAMP),
      transform: [{ translateY: -p / 2 }, { scale: grown }],
    };
  });

  if (Platform.OS !== "ios") return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute start-0 end-0 items-center"
      style={[{ top: center - MARK_SIZE / 2 }, style]}
    >
      <RefreshMark pull={pull} active={active} refreshing={refreshing} />
    </Animated.View>
  );
}

function RefreshMark({ pull, active, refreshing }: { pull: SharedValue<number>; active: SharedValue<number>; refreshing: boolean }) {
  const colors = useThemeColors();
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const time = useSharedValue(0);
  const clock = useFrameCallback((frame) => {
    time.value = frame.timeSinceFirstFrame;
  }, false);
  // The wave's clock runs only while refreshing.
  useEffect(() => {
    clock.setActive(refreshing);
  }, [clock, refreshing]);

  const fill = (part: (typeof ORDER)[number]) =>
    part === "dropper" || part === "pump" ? colors.markBottle : part === "crescent" ? `url(#moon-${id})` : `url(#leaf-${id})`;

  return (
    <Svg width={MARK_SIZE} height={MARK_SIZE} viewBox="8 8 240 240">
      <Defs>
        <LinearGradient id={`leaf-${id}`} x1="40" y1="90" x2="200" y2="250" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors.markLeafHi} />
          <Stop offset="1" stopColor={colors.markLeafLo} />
        </LinearGradient>
        <LinearGradient id={`moon-${id}`} x1="40" y1="20" x2="200" y2="120" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={colors.markMoonHi} />
          <Stop offset="1" stopColor={colors.markMoonLo} />
        </LinearGradient>
      </Defs>
      {ORDER.map((part, i) => (
        <Part key={part} d={MARK_SMALL[part]} base={colors.loaderFormFaint} lit={fill(part)} index={i} wave={WAVE[part]} pull={pull} active={active} time={time} />
      ))}
    </Svg>
  );
}

/** One part of the mark: faint, lit by the pull (in order), then by the wave while refreshing. */
function Part({
  d,
  base,
  lit,
  index,
  wave: [start, peak, end],
  pull,
  active,
  time,
}: {
  d: string;
  base: string;
  lit: string;
  index: number;
  wave: readonly [number, number, number];
  pull: SharedValue<number>;
  active: SharedValue<number>;
  time: SharedValue<number>;
}) {
  const props = useAnimatedProps(() => {
    if (active.value) return { opacity: keyframes(phase(time.value), [0, start, peak, end, 1], [0.3, 0.3, 1, 0.3, 0.3]) };
    const progress = pull.value / TRIGGER;
    return { opacity: Math.min(Math.max((progress - 0.15 - index * 0.11) / 0.25, 0), 1) };
  });
  return (
    <>
      <Path d={d} fill={base} />
      <AnimatedPath d={d} fill={lit} opacity={0} animatedProps={props} />
    </>
  );
}
