import { type ReactNode, useEffect } from "react";
import { I18nManager, type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  type AnimatedStyle,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from "react-native-svg";

import { type ThemeColors, useThemeColors } from "@/theme/colors";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

// Port of design/neem-welcome-illustration.svg (drawn on a 400 × 400 grid). Its CSS keyframes are
// rebuilt on one UI-thread clock: every part reads `time` (ms) and works out its own pose, so the
// whole scene stays in step. Parts that move as a block (orbits, cards, sparkles) are Views with
// their own Svg, so they turn and scale natively; inside the drawings only plain props animate.
const CYCLE_MS = 6000;
const TONE_MS = 24000;
// Frozen poses: with Reduce Motion the set-up is shown done; on an error, half way (no check).
const DONE_AT_MS = 4300;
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
/** Overshoots a little, then settles: the pop of cards and leaves. */
function backOut(x: number) {
  "worklet";
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2;
}
/** 0 → 1 → 0, eased, across one loop. */
function wave(p: number) {
  "worklet";
  return easeInOut(p < 0.5 ? p * 2 : 2 - p * 2);
}

type Clock = SharedValue<number>;

/**
 * A smiling person whose space is being set up: profile, preferences and a completed check pop in
 * around them while a neem sprout grows and the skin tone gently changes. Decorative (hidden from
 * screen readers). Mirrored in Arabic so bars fill and toggles slide in the reading direction.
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
    <View
      style={{ width: size, height: size, transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none">
      <Breathe time={time} s={s}>
        <Circle cx={200} cy={200} r={150} fill={c.artHalo} />
      </Breathe>
      <Spin time={time} s={s} period={60000}>
        <Circle
          cx={200}
          cy={200}
          r={172}
          fill="none"
          stroke={c.artSage}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray="1 11"
        />
        <Circle cx={200} cy={28} r={5} fill={c.artMid} />
      </Spin>
      <Spin time={time} s={s} period={38000} reverse>
        <Circle cx={358} cy={268} r={3.5} fill={c.artMid} opacity={0.6} />
      </Spin>

      <Person time={time} s={s} c={c} />

      {/* Card 1: the profile filling in. */}
      <Card time={time} s={s} box={[19, 93, 114, 60]} delay={0}>
        <Rect x={20} y={94} width={112} height={58} rx={16} fill={c.artCard} stroke={c.artCardLine} strokeWidth={1.5} />
        <Circle cx={46} cy={123} r={14} fill={c.artSoft} />
        <Circle cx={46} cy={119} r={4.6} fill={c.artMid} />
        <Path d="M37 131C38.5 126 42 124 46 124C50 124 53.5 126 55 131Z" fill={c.artMid} />
        <FillBar time={time} x={68} y={112} width={50} height={7} fill={c.artInk} opacity={0.8} />
        <FillBar time={time} x={68} y={127} width={34} height={6} fill={c.artSage} opacity={0.7} delay={250} />
      </Card>

      {/* Card 2: preferences switching on, a little gear at work. */}
      <Card
        time={time}
        s={s}
        box={[258, 96, 126, 94]}
        delay={450}
        overlay={<Gear time={time} s={s} c={c} offset={[258, 96]} />}>
        <Rect x={270} y={112} width={112} height={76} rx={16} fill={c.artCard} stroke={c.artCardLine} strokeWidth={1.5} />
        <Rect x={284} y={133} width={38} height={6} rx={3} fill={c.artSage} opacity={0.7} />
        <Toggle time={time} c={c} y={128} delay={0} />
        <Rect x={284} y={161} width={30} height={6} rx={3} fill={c.artSage} opacity={0.7} />
        <Toggle time={time} c={c} y={156} delay={500} />
      </Card>

      {/* Card 3: progress completes with a check. */}
      <Card time={time} s={s} box={[261, 243, 102, 66]} delay={900}>
        <Rect x={262} y={244} width={100} height={64} rx={16} fill={c.artCard} stroke={c.artCardLine} strokeWidth={1.5} />
        <Circle cx={292} cy={276} r={14} fill="none" stroke={c.artSoft} strokeWidth={4} />
        <Completion time={time} c={c} />
        <FillBar time={time} x={316} y={266} width={32} height={7} fill={c.artInk} opacity={0.8} />
        <FillBar time={time} x={316} y={281} width={20} height={6} fill={c.artSage} opacity={0.7} delay={250} />
      </Card>

      <Sprout time={time} s={s} c={c} />

      <Twinkle time={time} s={s} c={c} at={[92, 66]} r={11} lead={0} />
      <Twinkle time={time} s={s} c={c} at={[330, 224]} r={8} lead={1000} />
      <Twinkle time={time} s={s} c={c} at={[140, 358]} r={8} lead={2000} />
      <Twinkle time={time} s={s} c={c} at={[262, 52]} r={7} lead={1000} />
      <Mote time={time} s={s} c={c} at={[56, 214]} r={3} period={9000} lead={0} />
      <Mote time={time} s={s} c={c} at={[318, 340]} r={2.5} period={11000} lead={4000} />
      <Mote time={time} s={s} c={c} at={[160, 54]} r={2} period={11000} lead={4000} />
    </View>
  );
}

type Box = [x: number, y: number, width: number, height: number];

/** A View over `box` of the 400 grid, holding an Svg drawn in the grid's own coordinates. */
function Layer({
  s,
  box: [x, y, w, h],
  style,
  overlay,
  children,
}: {
  s: number;
  box: Box;
  style?: StyleProp<AnimatedStyle<ViewStyle>>;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Animated.View style={[{ position: "absolute", left: x * s, top: y * s, width: w * s, height: h * s }, style]}>
      <Svg width="100%" height="100%" viewBox={`${x} ${y} ${w} ${h}`}>
        {children}
      </Svg>
      {overlay}
    </Animated.View>
  );
}

function Breathe({ time, s, children }: { time: Clock; s: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.035 * wave(phase(time.value, CYCLE_MS)) }],
  }));
  return (
    <Layer s={s} box={[50, 50, 300, 300]} style={style}>
      {children}
    </Layer>
  );
}

function Spin({
  time,
  s,
  period,
  reverse = false,
  children,
}: {
  time: Clock;
  s: number;
  period: number;
  reverse?: boolean;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(reverse ? -360 : 360) * phase(time.value, period)}deg` }],
  }));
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

function Eye({ time, cx, c }: { time: Clock; cx: number; c: ThemeColors }) {
  const props = useAnimatedProps(() => {
    const p = phase(time.value, 5000);
    const open = p < 0.92 ? 1 : p < 0.95 ? 1 - 0.9 * ramp(p, 0.92, 0.95) : 0.1 + 0.9 * ramp(p, 0.95, 1);
    return { ry: 5.8 * open };
  });
  return <AnimatedEllipse cx={cx} cy={186} rx={4.6} ry={5.8} fill={c.artFeature} animatedProps={props} />;
}

/** The portrait, clipped to the halo and gently bobbing. */
function Person({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const bob = useAnimatedStyle(() => ({
    transform: [{ translateY: -3 * s * wave(phase(time.value, CYCLE_MS)) }],
  }));
  const feature = { fill: "none", stroke: c.artFeature, strokeLinecap: "round" } as const;

  return (
    <View
      style={{
        position: "absolute",
        left: 50 * s,
        top: 50 * s,
        width: 300 * s,
        height: 300 * s,
        borderRadius: 150 * s,
        overflow: "hidden",
      }}>
      <Animated.View style={[{ position: "absolute", left: -50 * s, top: -50 * s, width: 400 * s, height: 400 * s }, bob]}>
        <Svg width="100%" height="100%" viewBox="0 0 400 400">
          <Defs>
            <ClipPath id="nwi-face">
              <Ellipse cx={200} cy={178} rx={60} ry={72} />
            </ClipPath>
          </Defs>
          <Skin time={time} c={c} shapes={(fill) => <Rect x={178} y={232} width={44} height={80} rx={18} fill={fill} />} />
          <Path d="M178 236Q200 266 222 236V262Q200 274 178 262Z" fill="#000" opacity={0.13} />
          <Path d="M72 376C80 318 136 294 200 294C264 294 320 318 328 376Z" fill={c.artShirt} />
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
          <Circle cx={164} cy={210} r={10} fill={c.artBlush} opacity={0.28} />
          <Circle cx={236} cy={210} r={10} fill={c.artBlush} opacity={0.28} />
          <Path d="M166 166Q178 160 190 165" {...feature} strokeWidth={2.6} opacity={0.4} />
          <Path d="M210 165Q222 160 234 166" {...feature} strokeWidth={2.6} opacity={0.4} />
          <Eye time={time} cx={178} c={c} />
          <Eye time={time} cx={222} c={c} />
          <Path d="M201 196Q195 210 203 214" {...feature} strokeWidth={2.6} opacity={0.4} />
          <Path d="M185 225Q200 239 215 225" {...feature} strokeWidth={3.2} opacity={0.8} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** A floating card that pops in, holds, then lifts away each cycle, `delay` ms behind the first. */
function Card({
  time,
  s,
  box,
  delay,
  overlay,
  children,
}: {
  time: Clock;
  s: number;
  box: Box;
  delay: number;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const p = phase(time.value, CYCLE_MS, delay);
    const shown = ramp(p, 0, 0.1);
    const enter = backOut(shown);
    const leave = ramp(p, 0.88, 0.97);
    return {
      opacity: shown * (1 - leave),
      transform: [{ translateY: (10 * (1 - enter) - 6 * leave) * s }, { scale: 0.85 + 0.15 * enter - 0.04 * leave }],
    };
  });
  return (
    <Layer s={s} box={box} style={style} overlay={overlay}>
      {children}
    </Layer>
  );
}

/** A text line drawing itself from the start edge. */
function FillBar({
  time,
  x,
  y,
  width,
  height,
  fill,
  opacity,
  delay = 0,
}: {
  time: Clock;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  opacity: number;
  delay?: number;
}) {
  const props = useAnimatedProps(() => ({
    width: width * easeOut(ramp(phase(time.value, CYCLE_MS, delay), 0.12, 0.32)),
  }));
  return (
    <AnimatedRect
      x={x}
      y={y}
      width={0}
      height={height}
      rx={height / 2}
      fill={fill}
      opacity={opacity}
      animatedProps={props}
    />
  );
}

function Toggle({ time, c, y, delay }: { time: Clock; c: ThemeColors; y: number; delay: number }) {
  const on = useAnimatedProps(() => ({ opacity: ramp(phase(time.value, CYCLE_MS, delay), 0.26, 0.34) }));
  const knob = useAnimatedProps(() => ({
    cx: 344 + 14 * backOut(ramp(phase(time.value, CYCLE_MS, delay), 0.26, 0.34)),
  }));
  return (
    <>
      <Rect x={336} y={y} width={32} height={16} rx={8} fill={c.artOff} />
      <AnimatedRect x={336} y={y} width={32} height={16} rx={8} fill={c.artMid} opacity={0} animatedProps={on} />
      <AnimatedCircle cx={344} cy={y + 8} r={6} fill={c.artKnob} animatedProps={knob} />
    </>
  );
}

/** The ring closing, then the check drawing itself. */
function Completion({ time, c }: { time: Clock; c: ThemeColors }) {
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: 88 * (1 - easeInOut(ramp(phase(time.value, CYCLE_MS), 0.24, 0.58))),
  }));
  const check = useAnimatedProps(() => ({
    strokeDashoffset: 24 * (1 - easeOut(ramp(phase(time.value, CYCLE_MS), 0.6, 0.7))),
  }));
  return (
    <>
      <AnimatedCircle
        cx={292}
        cy={276}
        r={14}
        fill="none"
        stroke={c.artMid}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray="88"
        strokeDashoffset={88}
        transform="rotate(-90 292 276)"
        animatedProps={ring}
      />
      {/* A check never mirrors: undo the Arabic flip around its own centre. */}
      <G transform={I18nManager.isRTL ? "translate(584 0) scale(-1 1)" : undefined}>
        <AnimatedPath
          d="M285.5 276.5L290 281L298.5 271.5"
          fill="none"
          stroke={c.artMid}
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="24"
          strokeDashoffset={24}
          animatedProps={check}
        />
      </G>
    </>
  );
}

/** The spinning gear on card 2's corner, placed inside the card's view (origin `offset`). */
function Gear({ time, s, c, offset: [ox, oy] }: { time: Clock; s: number; c: ThemeColors; offset: [number, number] }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${360 * phase(time.value, 4000)}deg` }],
  }));
  const [x, y, w] = [261, 97.5, 22];
  return (
    <Animated.View
      style={[{ position: "absolute", left: (x - ox) * s, top: (y - oy) * s, width: w * s, height: w * s }, style]}>
      <Svg width="100%" height="100%" viewBox={`${x} ${y} ${w} ${w}`}>
        <G transform="translate(272 110)">
          <Path
            d="M-2.2-11H2.2L3-7.6 6-6.3 9-8.2 12.2-5 10.3-2 11.6 1 15 1.8V6.2L11.6 7 10.3 10 12.2 13 9 16.2 6 14.3 3 15.6 2.2 19H-2.2L-3 15.6-6 14.3-9 16.2-12.2 13-10.3 10-11.6 7-15 6.2V1.8L-11.6 1-10.3-2-12.2-5-9-8.2-6-6.3-3-7.6Z"
            transform="translate(0 -4) scale(.62)"
            fill={c.artSage}
          />
          <Circle cx={0} cy={-1.5} r={2.6} fill={c.artCard} />
        </G>
      </Svg>
    </Animated.View>
  );
}

/** A neem sprout in its pot: the stem draws up, then two leaves unfold from it. */
function Sprout({ time, s, c }: { time: Clock; s: number; c: ThemeColors }) {
  const stem = useAnimatedProps(() => {
    const p = phase(time.value, CYCLE_MS);
    return { strokeDashoffset: 40 * (1 - easeOut(ramp(p, 0.06, 0.28))), opacity: 1 - ramp(p, 0.88, 1) };
  });
  return (
    <>
      <Layer s={s} box={[70, 280, 16, 46]}>
        <AnimatedPath
          d="M78 322C78 310 76 300 80 288"
          fill="none"
          stroke={c.artMid}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray="40"
          strokeDashoffset={40}
          animatedProps={stem}
        />
      </Layer>
      <Leaf time={time} s={s} box={[57, 279, 23, 22]} origin="right bottom" delay={0}>
        <Path d="M79 300C66 300 57 291 58 280C70 281 78 288 79 300Z" fill={c.artMid} />
      </Leaf>
      <Leaf time={time} s={s} box={[79, 266, 23, 26]} origin="left bottom" delay={350}>
        <Path d="M80 291C92 289 102 279 101 267C88 269 80 278 80 291Z" fill={c.artSage} />
      </Leaf>
      <Layer s={s} box={[59, 321, 38, 30]}>
        <Path
          d="M60 322H96L92 346C91.6 348.4 90 350 87.5 350H68.5C66 350 64.4 348.4 64 346Z"
          fill={c.artPot}
        />
      </Layer>
    </>
  );
}

function Leaf({
  time,
  s,
  box,
  origin,
  delay,
  children,
}: {
  time: Clock;
  s: number;
  box: Box;
  origin: string;
  delay: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const p = phase(time.value, CYCLE_MS, delay);
    const grow = ramp(p, 0.22, 0.38);
    return {
      opacity: grow * (1 - ramp(p, 0.88, 1)),
      transform: [{ scale: Math.max(0.001, backOut(grow)) }],
    };
  });
  return (
    <Layer s={s} box={box} style={[{ transformOrigin: origin }, style]}>
      {children}
    </Layer>
  );
}

function Twinkle({
  time,
  s,
  c,
  at: [cx, cy],
  r,
  lead,
}: {
  time: Clock;
  s: number;
  c: ThemeColors;
  at: [number, number];
  r: number;
  lead: number;
}) {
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

function Mote({
  time,
  s,
  c,
  at: [cx, cy],
  r,
  period,
  lead,
}: {
  time: Clock;
  s: number;
  c: ThemeColors;
  at: [number, number];
  r: number;
  period: number;
  lead: number;
}) {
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
