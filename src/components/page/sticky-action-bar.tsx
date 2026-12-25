import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useThemeColors } from "@/theme/colors";
import { EASE_OUT, useMotion } from "@/theme/motion";

/**
 * A page's key actions, kept in reach. The page shows them inline first, in context; while they are
 * out of sight this bar carries the same actions, and it steps away when they are back in view.
 *
 * - `when="past"` (default): the actions sit near the top (a shop's Call / WhatsApp). The bar shows
 *   once the page has scrolled beyond `reveal`, the offset at which they are hidden under the top bar.
 * - `when="before"`: the actions sit at the end (the cart's Checkout). The bar shows until the page
 *   reaches `reveal`, the offset at which they scroll into view.
 *
 * It spans the bottom edge, like the product page's add-to-cart bar.
 *
 * Leave `reveal` undefined until it is measured, or to keep the bar away: it then stays hidden.
 */
export function StickyActionBar({
  scrollY,
  reveal,
  when = "past",
  children,
}: {
  scrollY: SharedValue<number>;
  reveal: number | undefined;
  when?: "past" | "before";
  children: React.ReactNode;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduce = useMotion().reduce;
  const shown = useSharedValue(0);
  // Hidden, the bar must not catch taps meant for the page under it.
  const [interactive, setInteractive] = useState(false);

  useAnimatedReaction(
    () => reveal !== undefined && (when === "past" ? scrollY.get() > reveal : scrollY.get() < reveal),
    (now, before) => {
      if (now === before) return;
      shown.set(reduce ? (now ? 1 : 0) : withTiming(now ? 1 : 0, { duration: now ? 280 : 200, easing: EASE_OUT }));
      scheduleOnRN(setInteractive, now);
    },
    [reveal, when, reduce],
  );

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * 24 }],
  }));

  return (
    <Animated.View pointerEvents={interactive ? "box-none" : "none"} className="absolute bottom-0 start-0 end-0" style={style}>
      <View className="flex-row items-center gap-2.5 bg-canvas px-4 pt-3" style={{ paddingBottom: insets.bottom + 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
        {children}
      </View>
    </Animated.View>
  );
}
