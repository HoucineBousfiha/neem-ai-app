import { type ReactNode, useEffect } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { EASE_OUT } from "@/theme/motion";

/**
 * The app's rise-in entrance (as `motion.rise`), driven by a plain animated style instead of a
 * layout animation. For screens iOS presents as a sheet (pushed over a full-screen modal, e.g. the
 * scan camera): a layout animation there reads the view's place while the sheet is still sliding in,
 * and items can be left stuck at the top of the screen. Still with Reduce Motion.
 */
export function RiseIn({
  delay = 0,
  distance = 14,
  className,
  style,
  children,
}: {
  delay?: number;
  distance?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    progress.set(withDelay(delay, withTiming(1, { duration: 560, easing: EASE_OUT })));
  }, [delay, progress, reduceMotion]);
  // Never fully transparent at the start, like motion.rise (native glass inside must stay drawn).
  const rise = useAnimatedStyle(() => ({
    opacity: 0.03 + progress.get() * 0.97,
    transform: [{ translateY: (1 - progress.get()) * distance }],
  }));
  return (
    <Animated.View className={className} style={[style, rise]}>
      {children}
    </Animated.View>
  );
}
