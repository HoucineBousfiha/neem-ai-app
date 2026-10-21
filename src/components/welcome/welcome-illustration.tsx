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
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { type ThemeColors, useThemeColors } from "@/theme/colors";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

// Port of design/neem-welcome-illustration.svg (drawn on a 400 × 400 grid). Its CSS keyframes are
// rebuilt on one UI-thread clock: every part reads `time` (ms) and works out its own pose, so the
// whole scene stays in step. Parts that move as a block (orbits, the scan frame, the floating marks,
// sparkles) are Views with their own Svg, so they move and scale natively; inside the drawings only
// plain props animate.
const BREATHE_MS = 6000;
const TONE_MS = 24000;
// The scan sweeps down the face and back up (3.6 s each way); the mesh draws itself every 7.2 s.
const SCAN_MS = 7200;
const MESH_MS = 7200;
const PULSE_MS = 2400;
// Frozen poses: with Reduce Motion the analysis is shown drawn; on an error, earlier on.
const DONE_AT_MS = 3960;
const STALLED_AT_MS = 2000;

/** Where 0…1 we are in a looping animation of `period` ms that starts after `delay` ms. */
function phase(t: number, period: number, delay = 0) {
  "worklet";
  if (t < delay) return 0;
  return ((t - delay) % period) / period;
}
/** 0…1 progress of `p` between two keyframes. */
function ramp(p: number, from: number, to: number) {
  "worklet";
  return Math.min(1, Math.max(0, (p - from) / (to - from)));
}
function easeOut(x: number) {
  "worklet";
  return 1 - (1 - x) ** 3;
}
function easeInOut(x: number) {
  "worklet";
  return -(Math.cos(Math.PI * x) - 1) / 2;
}
/** 0 → 1 → 0, eased, across one loop. */
function wave(p: number) {
  "worklet";
  return easeInOut(p < 0.5 ? p * 2 : 2 - p * 2);
}

type Clock = SharedValue<number>;

// The Neem symbol's two forms (src/components/brand/neem-mark.tsx).
const FORM = "M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z";

/**
 * A person getting a gentle skin analysis: a scan sweeps down the face, an analysis mesh draws itself
 * with pulsing points, a scan frame breathes around it, and the Neem leaf, the Neem forms and a
 * droplet float nearby while the skin tone gently changes. Decorative (hidden from screen readers).
 * Not mirrored in Arabic: it holds no text or direction, and the Neem marks never mirror.
 */
export function WelcomeIllustration({ size, still = false }: { size: number; still?: boolean }) {
  const c = useThemeColors();
  const reduceMotion = useReducedMotion();
  const animate = !still && !reduceMotion;
  const time = useSharedValue(animate ? 0 : reduceMotion ? DONE_AT_MS : STALLED_AT_MS);
  const clock = useFrameCallback((frame) => {
    time.value = frame.timeSinceFirstFrame;
  }, false);

  useEffect(() => {
    clock.setActive(animate);
    if (!animate) time.set(reduceMotion ? DONE_AT_MS : STALLED_AT_MS);
  }, [animate, reduceMotion, clock, time]);

  const s = size / 400;

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Breathe time={time} s={s}>
        <Circle cx={200} cy={200} r={150} fill={c.artHalo} />
      </Breathe>
      <Spin time={time} s={s} period={60000}>
        <Circle cx={200} cy={200} r={172} fill="none" stroke={c.artSage} strokeWidth={2} strokeLinecap="round" strokeDasharray="1 11" />
        <Circle cx={200} cy={28} r={5} fill={c.artMid} />
      </Spin>
      <Spin time={time} s={s} period={38000} reverse>
        <Circle cx={358} cy={268} r={3.5} fill={c.artMid} opacity={0.6} />
      </Spin>

      <Person time={time} s={s} c={c} />
      <ScanFrame time={time} s={s} c={c} />

      {/* The Neem leaf, floating. */}
      <Float time={time} s={s} box={[292, 70, 52, 52]} period={6000} lead={0}>
        <G transform="translate(318 96) rotate(8) scale(.78) translate(-57 -60)">
          <Path d="M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z" fill={c.artMid} />
          <Path d="M47.5 80C51.5 63 60 51 73 41.5" fill="none" stroke={c.artPoint} strokeWidth={2.4} strokeLinecap="round" opacity={0.85} />
        </G>
      </Float>
      {/* The Neem forms, floating. */}
      <Float time={time} s={s} box={[50, 228, 66, 66]} period={7000} lead={2000}>
        <G transform="translate(76 254)">
          <Path transform="translate(14 13) rotate(-42) scale(.72)" d={FORM} fill={c.artCapB} />
          <Path transform="rotate(-42) scale(.72)" d={FORM} fill={c.artInk} />
        </G>
      </Float>
      {/* A droplet, floating. */}
      <Float time={time} s={s} box={[307, 250, 30, 36]} period={5500} lead={1000}>
        <G transform="translate(322 270)">
          <Path d="M0-18C8-6 13 1 13 8A13 13 0 0 1-13 8C-13 1-8-6 0-18Z" fill={c.artMid} />
          <Ellipse cx={-5} cy={6} rx={3} ry={5} transform="rotate(20 -5 6)" fill={c.artPoint} opacity={0.7} />
        </G>
      </Float>

      <Twinkle time={time} s={s} c={c} at={[86, 120]} r={11} lead={0} />
      <Twinkle time={time} s={s} c={c} at={[300, 196]} r={8} lead={1000} />
      <Twinkle time={time} s={s} c={c} at={[118, 340]} r={8} lead={2000} />
      <Twinkle time={time} s={s} c={c} at={[262, 52]} r={7} lead={1000} />
      <Mote time={time} s={s} c={c} at={[104, 196]} r={3} period={9000} lead={0} />
      <Mote time={time} s={s} c={c} at={[296, 330]} r={2.5} period={11000} lead={4000} />
      <Mote time={time} s={s} c={c} at={[150, 58]} r={2} period={11000} lead={4000} />
    </View>
  );
}

type Box = [x: number, y: number, width: number, height: number];

/** A View over `box` of the 400 grid, holding an Svg drawn in the grid's own coordinates. */
function Layer({ s, box: [x, y, w, h], style, children }: { s: number; box: Box; style?: StyleProp<AnimatedStyle<ViewStyle>>; children: ReactNode }) {
  return (
    <Animated.View style={[{ position: "absolute", left: x * s, top: y * s, width: w * s, height: h * s }, style]}>
      <Svg width="100%" height="100%" viewBox={`${x} ${y} ${w} ${h}`}>
        {children}
      </Svg>
    </Animated.View>
  );
}

function Breathe({ time, s, children }: { time: Clock; s: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.035 * wave(phase(time.value, BREATHE_MS)) }] }));
  return (
    <Layer s={s} box={[50, 50, 300, 300]} style={style}>
      {children}
    </Layer>
  );
}

function Spin({ time, s, period, reverse = false, children }: { time: Clock; s: number; period: number; reverse?: boolean; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${(reverse ? -360 : 360) * phase(time.value, period)}deg` }] }));
  return (
    <Layer s={s} box={[0, 0, 400, 400]} style={style}>
      {children}
    </Layer>
  );
}

/** Fades the skin shapes it wraps in and out as tone `index` (1…4) of the 24 s cycle. */
function Tone({ time, index, children }: { time: Clock; index: number; children: ReactNode }) {
  const props = useAnimatedProps(() => {
    const p = phase(time.value, TONE_MS);
    // Each tone fades in over the one below; the last one fades out to reveal the first again.
    let opacity = easeInOut(ramp(p, (index - 1) * 0.2, index * 0.2));
    if (index < 4 && p >= 0.8) opacity = 0;
    if (index === 4) opacity *= 1 - easeInOut(ramp(p, 0.8, 1));
    return { opacity };
  });
  return <AnimatedG animatedProps={props}>{children}</AnimatedG>;
}

function Skin({ time, c, shapes }: { time: Clock; c: ThemeColors; shapes: (fill: string) => ReactNode }) {
  return c.artSkinTones.map((tone, i) =>
    i === 0 ? (
      <G key={tone}>{shapes(tone)}</G>
    ) : (
      <Tone key={tone} time={time} index={i}>
        {shapes(tone)}
      </Tone>
    ),
  );
}

/** The scan sweeping down the face and back: a soft glow with a bright line at its lower edge. */
function ScanSweep({ time, c }: { time: Clock; c: ThemeColors }) {
  const glow = useAnimatedProps(() => ({ y: 70 + 150 * wave(phase(time.value, SCAN_MS)) }));
  const line = useAnimatedProps(() => ({ y: 113 + 150 * wave(phase(time.value, SCAN_MS)) }));
  return (
    <G clipPath="url(#nwi-face)">
      <AnimatedRect x={130} y={70} width={140} height={44} fill="url(#nwi-scan-grad)" animatedProps={glow} />
      <AnimatedRect x={130} y={113} width={140} height={2.5} rx={1.25} fill={c.artPoint} opacity={0.9} animatedProps={line} />
    </G>
  );
}

const MESH = "M174 150L226 150L238 210L200 246L162 210Z M174 150L200 200L226 150 M162 210L200 200L238 210";
const POINTS: [number, number][] = [
  [174, 150],
  [226, 150],
  [238, 210],
  [200, 246],
  [162, 210],
  [200, 200],
];

/** The analysis mesh drawing itself across the face, then fading, every 7.2 s. */
function Mesh({ time, c }: { time: Clock; c: ThemeColors }) {
  const props = useAnimatedProps(() => {
    const p = phase(time.value, MESH_MS);
    const opacity = p < 0.15 ? 0.75 * ramp(p, 0, 0.15) : p < 0.55 ? 0.75 : 0.75 * (1 - ramp(p, 0.55, 0.85));
    return { strokeDashoffset: 420 * (1 - easeInOut(ramp(p, 0, 0.55))), opacity };
  });
  return (
    <AnimatedPath
      d={MESH}
      fill="none"
      stroke={c.artPoint}
      strokeWidth={1.4}
      strokeLinejoin="round"
      strokeDasharray="420"
      strokeDashoffset={420}
      opacity={0}
      animatedProps={props}
    />
  );
}

/** An analysis point with a ring pulsing out of it, `delay` ms behind the first. */
function Point({ time, c, at: [cx, cy], delay }: { time: Clock; c: ThemeColors; at: [number, number]; delay: number }) {
  const ring = useAnimatedProps(() => {
    const p = easeOut(phase(time.value, PULSE_MS, delay));
    const scale = 0.6 + 2 * p;
    return { r: 4 * scale, strokeWidth: 1.6 * scale, opacity: 0.9 * (1 - p) };
  });
  return (
    <>
      <Circle cx={cx} cy={cy} r={3} fill={c.artPoint} />
      <AnimatedCircle cx={cx} cy={cy} r={2.4} fill="none" stroke={c.artPoint} strokeWidth={1} opacity={0} animatedProps={ring} />
    </>
  );
}

/** The portrait, clipped to the halo, with the scan and the analysis over the face. */
function Person({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const feature = { fill: "none", stroke: c.artFeature, strokeLinecap: "round" } as const;

  return (
    <View style={{ position: "absolute", left: 50 * s, top: 50 * s, width: 300 * s, height: 300 * s, borderRadius: 150 * s, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: -50 * s, top: -50 * s, width: 400 * s, height: 400 * s }}>
        <Svg width="100%" height="100%" viewBox="0 0 400 400">
          <Defs>
            <ClipPath id="nwi-face">
              <Ellipse cx={200} cy={178} rx={60} ry={72} />
            </ClipPath>
            <LinearGradient id="nwi-scan-grad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.artScan} stopOpacity={0} />
              <Stop offset="1" stopColor={c.artScan} stopOpacity={0.6} />
            </LinearGradient>
          </Defs>
          <Skin time={time} c={c} shapes={(fill) => <Rect x={178} y={232} width={44} height={76} rx={18} fill={fill} />} />
          <Path d="M178 236Q200 266 222 236V262Q200 274 178 262Z" fill="#000" opacity={0.13} />
          <Path d="M72 372C80 318 136 294 200 294C264 294 320 318 328 372Z" fill={c.artShirt} />
          <Skin
            time={time}
            c={c}
            shapes={(fill) => (
              <>
                <Path d="M176 293Q200 322 224 293Z" fill={fill} />
                <Ellipse cx={140} cy={186} rx={9} ry={15} fill={fill} />
                <Ellipse cx={260} cy={186} rx={9} ry={15} fill={fill} />
                <Ellipse cx={200} cy={178} rx={60} ry={72} fill={fill} />
              </>
            )}
          />
          <G clipPath="url(#nwi-face)">
            <Path d="M128 90H272V138C246 126 154 126 128 138Z" fill={c.artBand} />
            <Path d="M134 128C160 118 240 118 266 128" fill="none" stroke={c.artSage} strokeWidth={2} opacity={0.7} />
          </G>
          <Circle cx={166} cy={212} r={10} fill={c.artBlush} opacity={0.28} />
          <Circle cx={234} cy={212} r={10} fill={c.artBlush} opacity={0.28} />
          <Path d="M166 166Q178 160 190 165" {...feature} strokeWidth={2.6} opacity={0.4} />
          <Path d="M210 165Q222 160 234 166" {...feature} strokeWidth={2.6} opacity={0.4} />
          {/* Eyes closed, smiling, while the analysis runs. */}
          <Path d="M168 186Q178 194 188 186" {...feature} strokeWidth={3.2} opacity={0.8} />
          <Path d="M212 186Q222 194 232 186" {...feature} strokeWidth={3.2} opacity={0.8} />
          <Path d="M201 196Q195 210 203 214" {...feature} strokeWidth={2.6} opacity={0.4} />
          <Path d="M188 228Q200 237 212 228" {...feature} strokeWidth={3.2} opacity={0.8} />

          <ScanSweep time={time} c={c} />
          <Mesh time={time} c={c} />
          {POINTS.map((at, i) => (
            <Point key={`${at[0]}-${at[1]}`} time={time} c={c} at={at} delay={i * 300} />
          ))}
        </Svg>
      </View>
    </View>
  );
}

/** The four scan-frame corners around the face, breathing in step with the scan. */
function ScanFrame({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const style = useAnimatedStyle(() => {
    const w = wave(phase(time.value, 3600));
    return { opacity: 1 - 0.3 * w, transform: [{ scale: 1 + 0.04 * w }] };
  });
  const corner = { fill: "none", stroke: c.artInk, strokeWidth: 3.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Layer s={s} box={[116, 92, 168, 176]} style={style}>
      <Path d="M122 120V98H144" {...corner} />
      <Path d="M256 98H278V120" {...corner} />
      <Path d="M278 240V262H256" {...corner} />
      <Path d="M144 262H122V240" {...corner} />
    </Layer>
  );
}

/** A mark floating up and down by 10, `lead` ms ahead of its own loop. */
function Float({ time, s, box, period, lead, children }: { time: Clock; s: number; box: Box; period: number; lead: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -10 * s * wave(phase(time.value + lead, period)) }] }));
  return (
    <Layer s={s} box={box} style={style}>
      {children}
    </Layer>
  );
}

function Twinkle({ time, s, c, at: [cx, cy], r, lead }: { time: Clock; s: number; c: ThemeColors; at: [number, number]; r: number; lead: number }) {
  const style = useAnimatedStyle(() => {
    const w = wave(phase(time.value + lead, 3000));
    return { opacity: 0.2 + 0.8 * w, transform: [{ scale: 0.4 + 0.6 * w }] };
  });
  const k = r * 0.32;
  const j = r * 0.11;
  return (
    <Layer s={s} box={[cx - r, cy - r, r * 2, r * 2]} style={style}>
      <Path
        transform={`translate(${cx} ${cy})`}
        d={`M0 ${-r}C${j} ${-k} ${k} ${-j} ${r} 0C${k} ${j} ${j} ${k} 0 ${r}C${-j} ${k} ${-k} ${j} ${-r} 0C${-k} ${-j} ${-j} ${-k} 0 ${-r}Z`}
        fill={c.artSpark}
      />
    </Layer>
  );
}

function Mote({ time, s, c, at: [cx, cy], r, period, lead }: { time: Clock; s: number; c: ThemeColors; at: [number, number]; r: number; period: number; lead: number }) {
  const style = useAnimatedStyle(() => {
    const w = wave(phase(time.value + lead, period));
    return { opacity: 0.35 + 0.55 * w, transform: [{ translateX: 6 * w * s }, { translateY: -14 * w * s }] };
  });
  return (
    <Layer s={s} box={[cx - r, cy - r, r * 2, r * 2]} style={style}>
      <Circle cx={cx} cy={cy} r={r} fill={c.artSage} />
    </Layer>
  );
}
