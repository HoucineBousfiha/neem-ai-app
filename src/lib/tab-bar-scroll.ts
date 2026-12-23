import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Platform } from "react-native";
import { Easing, makeMutable, useSharedValue, withTiming } from "react-native-reanimated";

/**
 * The tab bar steps aside while the buyer reads down a tab and comes back as soon as they scroll
 * up (quick return). iOS 26+ does it natively (`minimizeBehavior="onScrollDown"` shrinks the bar);
 * Android's glass bar slides away, driven from here, and what floats over it (Neem Plus, Explore's
 * Clear all) moves with it. On iOS the floating buttons stay put: the app can't read the native
 * bar's state, and a button dropped onto a bar that didn't shrink would cover a tab.
 */
export const TAB_BAR_STEPS_ASIDE = Platform.OS === "android";

/** 0 while the tab bar shows, 1 once it has stepped aside; animated in between. */
export const tabBarAway = makeMutable(0);

const TIMING = { duration: 220, easing: Easing.out(Easing.cubic) };
// Near the top the bar always shows; past it, a short scroll in one direction decides.
const TOP_ZONE = 40;
const HIDE_AFTER = 24;
const SHOW_AFTER = 12;

/**
 * For a tab screen's scroll handler: returns a worklet to call with each scroll event. The bar
 * comes back whenever the screen is shown again.
 */
export function useTabBarScroll() {
  const lastY = useSharedValue(0);
  const travel = useSharedValue(0);
  const away = useSharedValue(0);

  useFocusEffect(
    useCallback(() => {
      away.set(0);
      tabBarAway.set(withTiming(0, TIMING));
    }, [away]),
  );

  return (offsetY: number, contentHeight: number, viewHeight: number) => {
    "worklet";
    if (!TAB_BAR_STEPS_ASIDE) return;
    const maxY = Math.max(0, contentHeight - viewHeight);
    // The rubber band at either end is not a change of direction.
    const y = Math.min(Math.max(offsetY, 0), maxY);
    const dy = y - lastY.get();
    lastY.set(y);
    if (dy === 0) return;
    // Distance travelled in the current direction; turning around starts it again.
    const moved = Math.sign(dy) === Math.sign(travel.get()) ? travel.get() + dy : dy;
    travel.set(moved);
    let target = away.get();
    if (y < TOP_ZONE) target = 0;
    else if (moved > HIDE_AFTER) target = 1;
    else if (moved < -SHOW_AFTER) target = 0;
    if (target !== away.get()) {
      away.set(target);
      tabBarAway.set(withTiming(target, TIMING));
    }
  };
}
