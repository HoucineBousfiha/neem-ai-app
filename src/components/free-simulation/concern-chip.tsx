import { useEffect, useRef } from "react";
import { Pressable, Text } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { SOFT_SPRING, useMotion, usePressScale } from "@/theme/motion";

/**
 * Toggleable concern pill: frosted glass when off, forest when on. Grows to share its row with its
 * neighbours. Springs under the finger, and gives a small bounce when it turns on.
 */
export function ConcernChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const motion = useMotion();
  const press = usePressScale();
  const bounce = useSharedValue(1);
  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  const wasSelected = useRef(selected);

  useEffect(() => {
    if (selected && !wasSelected.current && !motion.reduce) {
      bounce.set(withSequence(withTiming(1.07, { duration: 120 }), withSpring(1, SOFT_SPRING)));
    }
    wasSelected.current = selected;
  }, [selected, motion.reduce, bounce]);

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      className="max-w-full grow"
    >
      <Animated.View style={press.style}>
        <Animated.View
          className={`h-[46px] items-center justify-center rounded-full px-[15px] ${selected ? "bg-brand" : GLASS_LITE}`}
          style={bounceStyle}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}
            className={`text-left font-sans-medium text-[16px] ${selected ? "text-on-brand" : "text-heading"}`}
          >
            {label}
          </Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}
