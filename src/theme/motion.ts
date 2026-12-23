import { useIsFocused, usePathname, useRoute } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";

// The app's motion language, shared with the website (website/components/motion.tsx): slow, soft
// and physical. Blocks rise into place on a long ease-out, lists cascade, small things pop on a
// spring, pressed controls give a little. With Reduce Motion every entrance is skipped (undefined)
// and values change at once.

/** The site's ease-out curve: fast start, long gentle landing (for Reanimated animations). */
export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** The same curve as a plain function, for JS-driven values. */
const easeOut = Easing.bezierFn(0.22, 1, 0.36, 1);
/** Settles without wobble; used for presses and layout changes. */
export const SOFT_SPRING = { damping: 18, stiffness: 220, mass: 0.8 } as const;

const RISE_MS = 560;
const STAGGER_MS = 70;
// Entrances start almost, but never fully, transparent: native Liquid Glass (GlassView) doesn't
// render inside a parent whose opacity is 0 (expo-glass-effect, "Known issues"), and doesn't recover
// when it fades in. At 3 % the start still reads as invisible.
const START_OPACITY = 0.03;

/** Entrances and layout transitions for a screen. Every builder is undefined with Reduce Motion. */
export function useMotion() {
  const reduce = useReducedMotion();
  return useMemo(() => {
    const rise = (delay = 0, distance = 16) =>
      reduce
        ? undefined
        : FadeInDown.delay(delay)
            .duration(RISE_MS)
            .easing(EASE_OUT)
            .withInitialValues({ opacity: START_OPACITY, transform: [{ translateY: distance }] });
    return {
      reduce,
      /** Fades up from a little below, on the long ease-out. */
      rise,
      /** Item `i` of a list that cascades in after `base` ms. */
      stagger: (i: number, base = 0, step = STAGGER_MS) => rise(base + i * step, 14),
      /** Small things (badges, chips, checks): scale up from 70 % on a spring. */
      pop: (delay = 0) =>
        reduce
          ? undefined
          : ZoomIn.delay(delay)
              .springify()
              .damping(14)
              .stiffness(200)
              .withInitialValues({ transform: [{ scale: 0.7 }] }),
      fadeIn: reduce ? undefined : FadeIn.duration(320).easing(EASE_OUT).withInitialValues({ opacity: START_OPACITY }),
      fadeOut: reduce ? undefined : FadeOut.duration(200),
      /** Siblings glide to their new place when something appears or goes. */
      layout: reduce ? undefined : LinearTransition.springify().damping(20).stiffness(170),
    };
  }, [reduce]);
}

/**
 * Spring press feedback for a Pressable: pass `onPressIn` / `onPressOut` to it and `style` to the
 * Animated.View that draws the control. Scales to `to` while held and springs back on release.
 */
export function usePressScale(to = 0.97) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => {
      if (!reduce) scale.set(withSpring(to, SOFT_SPRING));
    },
    onPressOut: () => {
      scale.set(withSpring(1, SOFT_SPRING));
    },
  };
}

/**
 * A number that counts up to `to` on the site's ease-out when it first renders (and again when
 * `to` changes). Returns the value to show; with Reduce Motion it is `to` straight away.
 */
export function useCountUp(to: number, { duration = 1100, delay = 0 }: { duration?: number; delay?: number } = {}) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    let start: number | null = null;
    const from = 0;
    const timer = setTimeout(() => {
      const step = (now: number) => {
        start ??= now;
        const t = Math.min(1, (now - start) / duration);
        setValue(from + (to - from) * easeOut(t));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [to, duration, delay, reduce]);

  return reduce ? to : value;
}

// The main tabs' paths: moving between two of them is a tab switch (a pushed page is not).
const TAB_PATHS = ["/home", "/explore", "/simulate", "/account"];

/**
 * Switching to a tab: its content fades up from a little below (220 ms), so changing tabs feels like
 * changing page, not like a cut. Only between tabs: a page pushed over the tab, or the way back from
 * it, leaves it be. A tab drops to the start as soon as another tab takes over (hidden by then), so
 * it arrives already there, and rises as soon as it has the focus.
 */
export function useTabEntrance() {
  const reduce = useReducedMotion();
  const pathname = usePathname();
  const focused = useIsFocused();
  const shown = useSharedValue(1);
  // This tab's own path, from its route ("explore" → "/explore"): native tabs render every tab at
  // launch, so the path shown at first render says nothing about which tab this is.
  const own = `/${useRoute().name}`;
  const previous = useRef(pathname);

  // Left for another tab: back to the start, out of sight.
  useEffect(() => {
    const before = previous.current;
    previous.current = pathname;
    if (!reduce && before === own && pathname !== own && TAB_PATHS.includes(pathname)) shown.set(0);
  }, [pathname, own, reduce, shown]);

  // Shown again: rise into place.
  useEffect(() => {
    if (focused && shown.get() < 1) shown.set(withTiming(1, { duration: 220, easing: EASE_OUT }));
  }, [focused, shown]);

  return useAnimatedStyle(() => ({
    opacity: 0.55 + 0.45 * shown.get(),
    transform: [{ translateY: (1 - shown.get()) * 8 }],
  }));
}
