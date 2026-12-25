import { type ReactNode, useCallback, useEffect, useId, useState } from "react";
import { Platform, RefreshControl, type StyleProp, View, type ViewStyle } from "react-native";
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
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { keyframes, phase, WAVE } from "@/components/brand/neem-loader";
import { MARK_SMALL } from "@/components/brand/neem-mark-paths";
import { GlassSurface } from "@/components/glass/glass-surface";
import { refreshHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// How far a pull goes before the mark is fully lit (about where iOS starts the refresh).
const TRIGGER = 96;
// The refresh shows for at least this long, so the mark's wave is seen even when the reload is quick.
const MIN_MS = 900;
const MARK_SIZE = 24;
const BADGE_SIZE = 42;
const RING_RADIUS = BADGE_SIZE / 2 - 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
// The parts light up in the order the launch splash builds the mark.
const ORDER = ["big", "lower", "upper", "dropper", "pump", "crescent"] as const;

/**
 * Pull to refresh with the Neem mark. The native RefreshControl keeps the gesture (its pull
 * distance, and holding the page down while it reloads); on iOS its spinner is hidden and
 * `PullIndicator` draws the mark instead. Android has no overscroll to draw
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
      // Not "transparent", which iOS reads as no color (its default gray spinner): the page's own
      // color at 1%, so no ghost of it shows behind the badge in light or dark.
      tintColor={`${colors.canvas}03`}
      colors={[colors.brand]}
      progressBackgroundColor={colors.canvas}
    />
  ) : undefined;

  return { pull, refreshing, onScroll, refreshControl };
}

/**
 * The Neem mark in a small round badge, with a ring that fills as the pull grows. Its parts light up
 * with the pull, and the loader's wave runs through them while the page reloads. Two places:
 * - in the scroll content (default), its middle at `center` (content y at rest): it drifts down at
 *   half the pull's speed, so it stays in the middle of the gap the pull opens;
 * - `over` a photo that stretches with the pull (`PullStretch`): put it after the scroll view, and it
 *   slides in to `center` on the screen.
 * iOS only (see useNeemRefresh). Decorative: the native control announces the refresh.
 */
export function PullIndicator({ pull, refreshing, center, over = false }: { pull: SharedValue<number>; refreshing: boolean; center: number; over?: boolean }) {
  const active = useSharedValue(refreshing ? 1 : 0);
  useEffect(() => {
    active.set(refreshing ? 1 : 0);
  }, [active, refreshing]);

  const style = useAnimatedStyle(() => {
    const p = pull.get();
    return {
      // It waits for a real pull: a bounce at the top of the page shows nothing.
      opacity: interpolate(p, over ? [32, 56] : [28, 54], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: over ? interpolate(p, [32, 56], [-16, 0], Extrapolation.CLAMP) : -p / 2 },
        { scale: interpolate(p, [28, 56], [0.8, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  if (Platform.OS !== "ios") return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute start-0 end-0 items-center"
      style={[{ top: center - BADGE_SIZE / 2 }, style]}
    >
      <GlassSurface radius={BADGE_SIZE / 2} style={{ width: BADGE_SIZE, height: BADGE_SIZE, alignItems: "center", justifyContent: "center" }}>
        <RefreshMark pull={pull} active={active} refreshing={refreshing} />
        <View className="absolute inset-0 items-center justify-center">
          <PullRing pull={pull} active={active} />
        </View>
      </GlassSurface>
    </Animated.View>
  );
}

/** The ring round the badge: drawn by the pull from the top, quiet while the page reloads. */
function PullRing({ pull, active }: { pull: SharedValue<number>; active: SharedValue<number> }) {
  const colors = useThemeColors();
  const props = useAnimatedProps(() => {
    const drawn = active.get() ? 1 : interpolate(pull.get(), [32, TRIGGER], [0, 1], Extrapolation.CLAMP);
    return { strokeDashoffset: RING_LENGTH * (1 - drawn), opacity: active.get() ? 0.35 : drawn > 0 ? 1 : 0 };
  });
  return (
    <Svg width={BADGE_SIZE} height={BADGE_SIZE} style={{ transform: [{ rotate: "-90deg" }] }}>
      <AnimatedCircle
        cx={BADGE_SIZE / 2}
        cy={BADGE_SIZE / 2}
        r={RING_RADIUS}
        fill="none"
        stroke={colors.brand}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray={[RING_LENGTH, RING_LENGTH]}
        animatedProps={props}
      />
    </Svg>
  );
}

/**
 * A photo or cover at the very top of a page: it keeps to the top of the screen and grows with the
 * pull, so no gap opens above it. `height` is its height at rest.
 */
export function PullStretch({ pull, height, style, children }: { pull: SharedValue<number>; height: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const stretch = useAnimatedStyle(() => {
    const p = pull.get();
    return { transform: [{ translateY: -p / 2 }, { scale: (height + p) / height }] };
  });
  return <Animated.View style={[{ height }, style, stretch]}>{children}</Animated.View>;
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
