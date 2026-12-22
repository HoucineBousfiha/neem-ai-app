import { type ReactNode, useEffect } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  type AnimatedStyle,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

import { keyframes } from "@/components/brand/neem-loader";
import { BACK_FORM, FORM, FRONT_FORM, LEAF } from "@/components/brand/legacy-symbol";
import { type ThemeColors, useThemeColors } from "@/theme/colors";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Port of the "06 · Check your email" board (Neem Widget Illustrations), drawn on a 400 × 320 grid:
// a letter rises out of a Neem-sealed envelope, its six code cells fill one by one, then a check
// pops in, on a 6 s loop driven by one UI-thread clock (like NeemLoader). The moving parts are Views
// with their own Svg. Reduce Motion shows the finished state: letter out, code filled, checked.
const LOOP_MS = 6000;
const TWINKLE_MS = 3000;
const W = 400;
const H = 320;
const CELLS = [136, 158, 180, 202, 224, 246];
const SPARK = "M0-11C1.2-3.5 3.5-1.2 11 0C3.5 1.2 1.2 3.5 0 11C-1.2 3.5-3.5 1.2-11 0C-3.5-1.2-1.2-3.5 0-11Z";

type Clock = SharedValue<number>;
type Box = [x: number, y: number, width: number, height: number];

function loop(t: number, ms: number, offset = 0) {
  "worklet";
  return (((t + offset) % ms) + ms) % ms / ms;
}

/** Decorative (hidden from screen readers); never mirrored in Arabic, like the Neem mark. */
export function EmailCodeIllustration({ width = 240 }: { width?: number }) {
  const c = useThemeColors();
  const reduceMotion = useReducedMotion();
  // Reduce Motion: hold the clock where everything is shown (letter risen, code filled, checked).
  const time = useSharedValue(reduceMotion ? LOOP_MS * 0.8 : 0);
  const clock = useFrameCallback((frame) => {
    time.value = frame.timeSinceFirstFrame;
  }, false);

  useEffect(() => {
    clock.setActive(!reduceMotion);
    if (reduceMotion) time.set(LOOP_MS * 0.8);
  }, [reduceMotion, clock, time]);

  const s = width / W;

  return (
    <View
      style={{ width, height: H * s }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {/* Behind the letter: halo, leaves, shadow and the envelope's back and flap. */}
      <Layer s={s} box={[0, 0, W, H]}>
        <Circle cx={200} cy={170} r={140} fill={c.emailHalo} />
        <Circle cx={200} cy={170} r={158} fill="none" stroke={c.emailOrbit} strokeWidth={2} strokeLinecap="round" strokeDasharray="1 11" />
        <Path d="M58 250C40 214 56 180 98 168C104 206 92 236 58 250Z" fill={c.emailLeaf} />
        <Path d="M62 244C70 220 80 198 94 176" fill="none" stroke={c.emailHalo} strokeWidth={2} strokeLinecap="round" />
        <Path d="M330 70C356 92 360 126 336 152C318 128 314 96 330 70Z" fill={c.emailLeafSoft} />
        <Ellipse cx={200} cy={296} rx={112} ry={9} fill={c.emailShadow} />
        <Rect x={100} y={150} width={200} height={130} rx={18} fill={c.emailBack} />
        <Path d="M104 156L200 86L296 156Z" fill={c.emailFlap} />
      </Layer>

      <Letter time={time} s={s} c={c} />

      {/* In front: the envelope's pocket and its Neem seal. */}
      <Layer s={s} box={[0, 0, W, H]}>
        <Path
          d="M100 168L200 232L300 168V262A18 18 0 0 1 282 280H118A18 18 0 0 1 100 262Z"
          fill={c.emailPocket}
          stroke={c.emailLine}
          strokeWidth={1.5}
        />
        <Circle cx={200} cy={254} r={17} fill="#1F4A33" stroke={c.emailLine} strokeWidth={1.5} />
        {/* The seal's mark, cream on forest in both themes (86 × 86 mark grid → 22 px). */}
        <G transform="translate(189 243) scale(0.2558) translate(-16 -17)">
          <Path transform={BACK_FORM} d={FORM} fill="#B9CC9F" />
          <Path transform={FRONT_FORM} d={FORM} fill="#F5EEDC" />
          <Path d={LEAF} fill="none" stroke="#1F4A33" strokeWidth={4} />
          <Path d={LEAF} fill="#3D6B47" />
        </G>
      </Layer>

      <Check time={time} s={s} c={c} />
      <Sparkle time={time} s={s} c={c} x={92} y={92} scale={1} offset={0} />
      <Sparkle time={time} s={s} c={c} x={326} y={216} scale={0.75} offset={1000} />
      <Sparkle time={time} s={s} c={c} x={156} y={52} scale={0.6} offset={2000} />
    </View>
  );
}

/** A View over `box` of the 400 × 320 grid, holding an Svg drawn in the grid's own coordinates. */
function Layer({ s, box: [x, y, w, h], style, children }: { s: number; box: Box; style?: StyleProp<AnimatedStyle<ViewStyle>>; children: ReactNode }) {
  return (
    <Animated.View style={[{ position: "absolute", left: x * s, top: y * s, width: w * s, height: h * s }, style]}>
      <Svg width="100%" height="100%" viewBox={`${x} ${y} ${w} ${h}`}>
        {children}
      </Svg>
    </Animated.View>
  );
}

/** The letter, clipped to the envelope's column, rising out of it; the code cells fill in turn. */
function Letter({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const rise = useAnimatedStyle(() => ({
    transform: [{ translateY: keyframes(loop(time.value, LOOP_MS), [0, 0.14, 0.92, 1], [44, 0, 0, 44]) * s }],
  }));

  return (
    <View style={{ position: "absolute", left: 90 * s, top: 0, width: 220 * s, height: 280 * s, overflow: "hidden" }}>
      <Animated.View style={[{ position: "absolute", left: -90 * s, top: 0, width: W * s, height: 280 * s }, rise]}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} 280`}>
          <Rect x={126} y={92} width={148} height={160} rx={14} fill={c.emailCard} stroke={c.emailLine} strokeWidth={1.5} />
          {/* The Neem mark, 24 px at (138, 103). A stroke under the leaf draws its rim (the design's
              paint-order: stroke, which react-native-svg lacks). */}
          <G transform="translate(138 103) scale(0.2791) translate(-16 -17)">
            <Path transform={BACK_FORM} d={FORM} fill={c.emailMarkBack} />
            <Path transform={FRONT_FORM} d={FORM} fill={c.emailMarkFront} />
            <Path d={LEAF} fill="none" stroke={c.emailCard} strokeWidth={5} />
            <Path d={LEAF} fill={c.emailMarkLeaf} />
          </G>
          <Rect x={170} y={108} width={78} height={8} rx={4} fill={c.emailInk} opacity={0.8} />
          <Rect x={170} y={120} width={48} height={6} rx={3} fill={c.emailSoft} />
          {CELLS.map((x) => (
            <Rect key={x} x={x} y={136} width={18} height={24} rx={5} fill={c.emailCell} stroke={c.emailLine} strokeWidth={1.2} />
          ))}
          {CELLS.map((x, i) => (
            <CodeDot key={x} time={time} cx={x + 9} index={i} color={c.emailInk} />
          ))}
          <Rect x={146} y={172} width={108} height={20} rx={10} fill={c.emailInk} />
          <Path
            d="M192 182H208M203 177L208 182L203 187"
            fill="none"
            stroke={c.emailOnInk}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** One digit of the code: pops in after the one before it, stays until the loop resets. */
function CodeDot({ time, cx, index, color }: { time: Clock; cx: number; index: number; color: string }) {
  const start = 0.2 + index * 0.06;
  const props = useAnimatedProps(() => {
    const p = loop(time.value, LOOP_MS);
    const stops = [0, start, start + 0.04, 0.92, 0.97, 1];
    return {
      opacity: keyframes(p, stops, [0, 0, 1, 1, 0, 0]),
      r: 3.5 * keyframes(p, stops, [0.3, 0.3, 1, 1, 1, 1]),
    };
  });
  return <AnimatedCircle cx={cx} cy={148} r={3.5} fill={color} opacity={0} animatedProps={props} />;
}

/** The check that pops in once the code is filled. */
function Check({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const style = useAnimatedStyle(() => {
    const p = loop(time.value, LOOP_MS);
    const stops = [0, 0.58, 0.64, 0.92, 0.97, 1];
    return {
      opacity: keyframes(p, stops, [0, 0, 1, 1, 0, 0]),
      transform: [{ scale: keyframes(p, stops, [0.4, 0.4, 1, 1, 0.6, 0.6]) }],
    };
  });
  return (
    <Layer s={s} box={[268, 78, 44, 44]} style={style}>
      <Circle cx={290} cy={100} r={20} fill={c.emailAccent} />
      <Path d="M281 100.5L287.5 107L299 94" fill="none" stroke={c.emailOnInk} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Layer>
  );
}

/** A four-point sparkle twinkling on its own 3 s beat. */
function Sparkle({ time, s, c, x, y, scale, offset }: { time: Clock; s: number; c: ThemeColors; x: number; y: number; scale: number; offset: number }) {
  const style = useAnimatedStyle(() => {
    const p = loop(time.value, TWINKLE_MS, offset);
    return {
      opacity: keyframes(p, [0, 0.5, 1], [0.25, 1, 0.25]),
      transform: [{ scale: keyframes(p, [0, 0.5, 1], [0.4, 1, 0.4]) }],
    };
  });
  const r = 11 * scale;
  return (
    <Layer s={s} box={[x - r, y - r, 2 * r, 2 * r]} style={style}>
      <Path d={SPARK} transform={`translate(${x} ${y}) scale(${scale})`} fill={c.emailAccent} />
    </Layer>
  );
}
