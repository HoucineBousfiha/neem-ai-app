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

import { BACK_FORM, FORM, FRONT_FORM, LEAF, VEIN } from "@/components/brand/legacy-symbol";
import { type ThemeColors, useThemeColors } from "@/theme/colors";

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Port of design/neem-loading.svg (drawn on a 240 × 240 grid). The mark's CSS keyframes run on one
// UI-thread clock; the halo and the leaf scale as Views with their own Svg, and each form lights up
// by fading in a deeper copy of itself over it.
const PULSE_MS = 2400;
const BAR_MS = 1600;
// Reduce Motion stills the mark but keeps the bar moving, slower.
const BAR_REDUCED_MS = 3200;
// The Neem mark (86 × 86 around 59, 60) centred in the halo.
const MARK = "translate(120 104) scale(1.12) translate(-59 -60)";

function phase(t: number) {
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
 * The Neem mark breathing in a sage halo, its forms lighting up one after another (back form, front
 * form, then the leaf), over an indeterminate progress bar. `still` freezes the mark and hides the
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

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Halo time={time} s={s} c={c} />
      <Layer s={s} box={[0, 0, 240, 240]}>
        <G transform={MARK}>
          <Form time={time} transform={BACK_FORM} base={c.loaderFormFaint} lit={c.loaderFormSoft} stops={[0, 0.18, 0.45, 1]} values={[0, 1, 0, 0]} />
          <Form time={time} transform={FRONT_FORM} base={c.loaderFormSoft} lit={c.loaderForm} stops={[0, 0.15, 0.35, 0.65, 1]} values={[0, 0, 1, 0, 0]} />
        </G>
      </Layer>
      <Leaf time={time} s={s} c={c} />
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

/** A Neem form in its `base` shade, lighting up to `lit` along the keyframes. */
function Form({ time, transform, base, lit, stops, values }: { time: Clock; transform: string; base: string; lit: string; stops: number[]; values: number[] }) {
  const props = useAnimatedProps(() => ({ opacity: keyframes(phase(time.value), stops, values) }));
  return (
    <G transform={transform}>
      <Path d={FORM} fill={base} />
      <AnimatedPath d={FORM} fill={lit} opacity={0} animatedProps={props} />
    </G>
  );
}

/** The leaf, with a halo-coloured gap around it and its vein knocked out, swelling after the forms. */
function Leaf({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: keyframes(phase(time.value), [0, 0.35, 0.58, 0.85, 1], [1, 1, 1.07, 1, 1]) }],
  }));
  // Centred on the leaf, so it swells about its own middle.
  return (
    <Layer s={s} box={[89.3, 72, 64, 64]} style={style}>
      <G transform={MARK}>
        <Path d={LEAF} fill="none" stroke={c.loaderHalo} strokeWidth={3} />
        <Path d={LEAF} fill={c.loaderLeaf} />
        <Path d={VEIN} fill="none" stroke={c.loaderHalo} strokeWidth={1.8} strokeLinecap="round" />
      </G>
    </Layer>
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
