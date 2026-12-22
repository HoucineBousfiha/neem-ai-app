import { type ReactNode, useEffect } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  type AnimatedStyle,
  cancelAnimation,
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, G, Path } from "react-native-svg";

import { MARK as MARK_PATHS, MARK_SMALL } from "@/components/brand/neem-mark-paths";
import { type ThemeColors, useThemeColors } from "@/theme/colors";

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Drawn on a 240 × 240 grid (after design/neem-loading.svg, now with the marketplace mark). The
// keyframes run on one UI-thread clock; the halo scales as a View with its own Svg, and each part of
// the mark lights up by fading in a deeper copy of itself over it.
const PULSE_MS = 2400;
const BAR_MS = 1600;
// Reduce Motion stills the mark but keeps the bar moving, slower.
const BAR_REDUCED_MS = 3200;
// The Neem mark (its 240-unit box around 128, 127.2) centred in the halo.
const MARK = "translate(120 104) scale(0.43) translate(-128 -127.2)";
// The parts light up in a wave, in the order the launch splash builds the mark: the three leaves,
// the two bottles, then the crescent. Each lights over its own stretch of the 2.4 s pulse.
export const WAVE = {
  big: [0.02, 0.14, 0.34],
  lower: [0.08, 0.2, 0.4],
  upper: [0.13, 0.25, 0.45],
  dropper: [0.26, 0.38, 0.58],
  pump: [0.32, 0.44, 0.64],
  crescent: [0.42, 0.56, 0.8],
} as const;

export function phase(t: number) {
  "worklet";
  return (t % PULSE_MS) / PULSE_MS;
}
function easeInOut(x: number) {
  "worklet";
  return -(Math.cos(Math.PI * x) - 1) / 2;
}
/** The value at `p` (0…1) of CSS-style keyframes, eased within each step. */
export function keyframes(p: number, stops: number[], values: number[]) {
  "worklet";
  for (let i = 1; i < stops.length; i++) {
    if (p <= stops[i]) {
      const x = easeInOut((p - stops[i - 1]) / (stops[i] - stops[i - 1]));
      return values[i - 1] + (values[i] - values[i - 1]) * x;
    }
  }
  return values[values.length - 1];
}

type Clock = SharedValue<number>;

/**
 * The Neem mark in a breathing sage halo, its parts lighting up one after another (leaves, bottles,
 * then the crescent), over an indeterminate progress bar. `still` freezes the mark and hides the
 * bar (nothing is loading any more). Decorative (hidden from screen readers). Not mirrored in Arabic:
 * the Neem mark never mirrors.
 */
export function NeemLoader({ size, still = false }: { size: number; still?: boolean }) {
  const c = useThemeColors();
  const reduceMotion = useReducedMotion();
  const animate = !still && !reduceMotion;
  const time = useSharedValue(0);
  const clock = useFrameCallback((frame) => {
    time.value = frame.timeSinceFirstFrame;
  }, false);

  useEffect(() => {
    clock.setActive(animate);
    if (!animate) time.set(0);
  }, [animate, clock, time]);

  const s = size / 240;
  // The mark is drawn at about 43% of the loader: the small cut keeps its gaps open in small loaders.
  const paths = size * 0.43 < 48 ? MARK_SMALL : MARK_PATHS;

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Halo time={time} s={s} c={c} />
      <Layer s={s} box={[0, 0, 240, 240]}>
        <G transform={MARK}>
          {(["crescent", "dropper", "pump", "upper", "lower", "big"] as const).map((part) => (
            <Part
              key={part}
              time={time}
              d={paths[part]}
              base={c.loaderFormFaint}
              lit={part === "dropper" || part === "pump" ? c.loaderLeaf : c.loaderForm}
              wave={WAVE[part]}
            />
          ))}
        </G>
      </Layer>
      {!still && <Bar s={s} c={c} reduceMotion={reduceMotion} />}
    </View>
  );
}

type Box = [x: number, y: number, width: number, height: number];

/** A View over `box` of the 240 grid, holding an Svg drawn in the grid's own coordinates. */
function Layer({ s, box: [x, y, w, h], style, children }: { s: number; box: Box; style?: StyleProp<AnimatedStyle<ViewStyle>>; children: ReactNode }) {
  return (
    <Animated.View style={[{ position: "absolute", left: x * s, top: y * s, width: w * s, height: h * s }, style]}>
      <Svg width="100%" height="100%" viewBox={`${x} ${y} ${w} ${h}`}>
        {children}
      </Svg>
    </Animated.View>
  );
}

function Halo({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: keyframes(phase(time.value), [0, 0.5, 1], [0.96, 1, 0.96]) }] }));
  return (
    <Layer s={s} box={[52, 36, 136, 136]} style={style}>
      <Circle cx={120} cy={104} r={68} fill={c.loaderHalo} />
    </Layer>
  );
}

/** A part of the mark in its `base` shade, lighting up to `lit` (start, peak, end of its `wave`). */
function Part({ time, d, base, lit, wave: [start, peak, end] }: { time: Clock; d: string; base: string; lit: string; wave: readonly [number, number, number] }) {
  const props = useAnimatedProps(() => ({ opacity: keyframes(phase(time.value), [0, start, peak, end, 1], [0, 0, 1, 0, 0]) }));
  return (
    <>
      <Path d={d} fill={base} />
      <AnimatedPath d={d} fill={lit} opacity={0} animatedProps={props} />
    </>
  );
}

/** Indeterminate progress: a short bar sliding through the track. */
function Bar({ s, c, reduceMotion }: { s: number; c: ThemeColors; reduceMotion: boolean }) {
  const x = useSharedValue(-40);
  useEffect(() => {
    x.set(-40);
    x.set(
      withRepeat(
        withTiming(120, { duration: reduceMotion ? BAR_REDUCED_MS : BAR_MS, easing: Easing.bezier(0.45, 0, 0.25, 1), reduceMotion: ReduceMotion.Never }),
        -1,
        false,
        undefined,
        ReduceMotion.Never,
      ),
    );
    return () => cancelAnimation(x);
  }, [reduceMotion, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * s }] }));

  return (
    <View
      style={{ position: "absolute", left: 60 * s, top: 196 * s, width: 120 * s, height: 6 * s, borderRadius: 3 * s, overflow: "hidden", backgroundColor: c.loaderHalo }}
    >
      <Animated.View style={[{ width: 40 * s, height: 6 * s, borderRadius: 3 * s, backgroundColor: c.loaderForm }, style]} />
    </View>
  );
}
