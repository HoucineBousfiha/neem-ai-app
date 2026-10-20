import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useThemeColors } from "@/theme/colors";
import { SOFT_SPRING } from "@/theme/motion";

// Past this share of the row's width (or a quick flick), letting go deletes it.
const DELETE_AT = 0.35;
const FLICK = 900;

/**
 * A row the user can swipe away, either way (so it reads the same in Arabic): it follows the
 * finger, uncovering a red strip with a trash icon, then slides off and calls `onDelete`; a short
 * swipe springs back. Vertical scrolling is left alone.
 */
export function SwipeToDelete({ children, onDelete }: { children: ReactNode; onDelete: () => void }) {
  const colors = useThemeColors();
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  const pan = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      x.set(e.translationX);
    })
    .onEnd((e) => {
      const w = width.get();
      const far = Math.abs(x.get()) > w * DELETE_AT || Math.abs(e.velocityX) > FLICK;
      if (far && w > 0) {
        const side = Math.sign(x.get() || e.velocityX);
        x.set(
          withTiming(side * w, { duration: 180 }, (finished) => {
            if (finished) scheduleOnRN(onDelete);
          }),
        );
      } else {
        x.set(withSpring(0, SOFT_SPRING));
      }
    });

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  // Red only where the row has moved away (translateX is physical, so these sides are too).
  // No padding on the strips (it would keep them from closing to nothing at rest).
  const leftStrip = useAnimatedStyle(() => ({ width: Math.max(0, x.get()), opacity: x.get() > 0 ? 1 : 0 }));
  const rightStrip = useAnimatedStyle(() => ({ width: Math.max(0, -x.get()), opacity: x.get() < 0 ? 1 : 0 }));
  const strip = { position: "absolute", top: 0, bottom: 0, backgroundColor: colors.danger, overflow: "hidden" } as const;
  const trash = <SymbolView name={{ ios: "trash.fill", android: "delete" }} size={18} tintColor={colors.onBrand} />;
  const icon = { position: "absolute", top: 0, bottom: 0, justifyContent: "center" } as const;

  return (
    <View onLayout={(e) => width.set(e.nativeEvent.layout.width)}>
      <Animated.View pointerEvents="none" style={[strip, { left: 0 }, leftStrip]}>
        <View style={[icon, { left: 22 }]}>{trash}</View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[strip, { right: 0 }, rightStrip]}>
        <View style={[icon, { right: 22 }]}>{trash}</View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={row}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}
