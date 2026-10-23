import { useEffect, useRef, useState, type RefObject } from "react";
import { I18nManager, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { readPreferences, writePreferences } from "@/lib/preferences";
import { useThemeColors } from "@/theme/colors";

// The hand drawing: index finger up, fingertip at TIP in its 46×52 box.
const VIEW_W = 46;
const VIEW_H = 52;
const TIP = { x: 18.5, y: 4 };
const SIZE = 40;
const SCALE = SIZE / VIEW_W;
const OPACITY = 0.55;

// Timeline (ms): fade in under the language pill and tap it, glide to the demo button and tap it,
// then fade away. Nothing in it takes touches.
const START_AFTER = 1900;
const TAP_1 = 600;
const MOVE_AT = 1700;
const MOVE = 900;
const TAP_2 = MOVE_AT + MOVE + 120;
const FADE_AT = TAP_2 + 1100;
const END = FADE_AT + 500;

type Point = { x: number; y: number };

const measure = (ref: RefObject<View | null>) =>
  new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
    if (!ref.current) return resolve(null);
    ref.current.measureInWindow((x, y, width, height) => resolve(width ? { x, y, width, height } : null));
  });

/**
 * First launch only: a faint drawn hand shows that the language can be changed and that there is a
 * short demo, by tapping each once. It only shows; the controls under it work as usual.
 */
export function WelcomeHint({
  language,
  demo,
}: {
  language: RefObject<View | null>;
  demo: RefObject<View | null>;
}) {
  const [targets, setTargets] = useState<[Point, Point] | null>(null);
  const [done, setDone] = useState(() => !!readPreferences().welcomeHintSeen);
  const self = useRef<View>(null);

  useEffect(() => {
    if (done) return;
    // Wait for Welcome's entrance to settle, then find both controls where they ended up.
    const timer = setTimeout(async () => {
      const [origin, pill, button] = await Promise.all([measure(self), measure(language), measure(demo)]);
      // Shown once, even if it is cut short (a language change restarts the app).
      writePreferences({ welcomeHintSeen: true });
      if (!origin || !pill || !button) return setDone(true);
      const rtl = I18nManager.isRTL;
      setTargets([
        { x: pill.x - origin.x + pill.width / 2, y: pill.y - origin.y + pill.height / 2 + 4 },
        // The play icon, at the button's start edge.
        { x: button.x - origin.x + (rtl ? button.width - 22 : 22), y: button.y - origin.y + button.height / 2 + 4 },
      ]);
    }, START_AFTER);
    return () => clearTimeout(timer);
  }, [done, language, demo, self]);

  useEffect(() => {
    if (!targets) return;
    const timer = setTimeout(() => setDone(true), END + 100);
    return () => clearTimeout(timer);
  }, [targets]);

  if (done) return null;
  return (
    <View
      ref={self}
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // Above Welcome's copy block, which is itself raised over the face (zIndex 1) for the demo button.
      style={{ position: "absolute", inset: 0, zIndex: 10, elevation: 10 }}
    >
      {targets && <Hand from={targets[0]} to={targets[1]} />}
    </View>
  );
}

function Hand({ from, to }: { from: Point; to: Point }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(from.x);
  const y = useSharedValue(from.y + 28);
  const opacity = useSharedValue(0);
  const press = useSharedValue(1);
  const ripple = useSharedValue(0);

  useEffect(() => {
    const ease = Easing.inOut(Easing.cubic);
    const move = reduceMotion ? 0 : MOVE;
    const tap = () => withSequence(withTiming(0.86, { duration: 140 }), withTiming(1, { duration: 220 }));
    const ring = () => withSequence(withTiming(1, { duration: 650, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 0 }));

    opacity.set(withSequence(withTiming(OPACITY, { duration: 400 }), withDelay(FADE_AT - 400, withTiming(0, { duration: 500 }))));
    x.set(withDelay(MOVE_AT, withTiming(to.x, { duration: move, easing: ease })));
    const rise = reduceMotion ? 0 : TAP_1 - 40;
    y.set(
      withSequence(
        withTiming(from.y, { duration: rise, easing: Easing.out(Easing.cubic) }),
        withDelay(MOVE_AT - rise, withTiming(to.y, { duration: move, easing: ease })),
      ),
    );
    press.set(withSequence(withDelay(TAP_1, tap()), withDelay(TAP_2 - TAP_1 - 360, tap())));
    ripple.set(withSequence(withDelay(TAP_1 + 40, ring()), withDelay(TAP_2 - TAP_1 - 650, ring())));
  }, [from, to, reduceMotion, x, y, opacity, press, ripple]);

  // The fingertip sits on the point; the hand hangs below it.
  const hand = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() - TIP.x * SCALE },
      { translateY: y.get() - TIP.y * SCALE },
      { scale: press.get() },
    ],
  }));
  const ring = useAnimatedStyle(() => ({
    opacity: ripple.get() === 0 ? 0 : 0.7 * (1 - ripple.get()),
    transform: [{ scale: 0.4 + ripple.get() * 1.2 }],
  }));

  return (
    <Animated.View
      style={[
        // Pressing shrinks the hand toward its fingertip.
        { position: "absolute", left: 0, top: 0, width: SIZE, height: VIEW_H * SCALE, transformOrigin: `${TIP.x * SCALE}px ${TIP.y * SCALE}px` },
        hand,
      ]}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            left: TIP.x * SCALE - 16,
            top: TIP.y * SCALE - 16,
            width: 32,
            height: 32,
            borderRadius: 16,
            borderWidth: 1.5,
            borderColor: colors.mark,
          },
          ring,
        ]}
      />
      <Svg width={SIZE} height={VIEW_H * SCALE} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
        <Path
          d="M15 30V7.5a3.5 3.5 0 0 1 7 0V23a3.5 3.5 0 0 1 7 0v2a3.5 3.5 0 0 1 7 0v2a3 3 0 0 1 6 0v10c0 7-5 12-12 12h-6c-4.5 0-8-2-10.5-6l-6-9a3 3 0 0 1 4.6-3.8L15 33Z"
          fill={colors.canvas}
          stroke={colors.heading}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Path d="M22 23v7M29 25v6M36 27v5" stroke={colors.heading} strokeWidth={1.6} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}
