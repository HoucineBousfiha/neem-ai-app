import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";

const FIRST_MS = 900;
const EVERY_MS = 6000;
const step = (value: number, duration: number) => withTiming(value, { duration, easing: Easing.inOut(Easing.quad) });

/**
 * The flame beside every "Deals" (tab, filter, section): the one warm colour among the greens. It
 * flickers once when the page opens, then now and then while the page is on screen; still with
 * Reduce Motion. Decorative: the word next to it says it all.
 */
export function DealFlame({ size = 15, onBrand = false }: { size?: number; onBrand?: boolean }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const flicker = useSharedValue(0);

  useFocusEffect(
    useCallback(() => {
      if (reduceMotion) return;
      const play = () => flicker.set(withSequence(step(1, 160), step(-0.5, 180), step(0.5, 160), step(0, 200)));
      const first = setTimeout(play, FIRST_MS);
      const again = setInterval(play, EVERY_MS);
      return () => {
        clearTimeout(first);
        clearInterval(again);
        flicker.set(0);
      };
    }, [flicker, reduceMotion]),
  );

  const style = useAnimatedStyle(() => ({
    transformOrigin: "bottom",
    transform: [{ scale: 1 + Math.abs(flicker.get()) * 0.16 }, { rotate: `${flicker.get() * 7}deg` }],
  }));

  return (
    <Animated.View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SymbolView name={{ ios: "flame.fill", android: "local_fire_department" }} size={size} tintColor={onBrand ? colors.flameOnBrand : colors.flame} />
    </Animated.View>
  );
}
