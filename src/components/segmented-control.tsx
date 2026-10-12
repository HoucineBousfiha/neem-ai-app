import { useEffect } from "react";
import { I18nManager, Pressable, Text } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";

// The forest pill floats inside the glass track with this much glass showing around it.
const INSET = 3;

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Smaller pill for settings rows; the default matches the choose-model tabs. */
  size?: "default" | "compact";
};

/** Pill segmented control; the forest pill slides to the selected option. */
export function SegmentedControl<T extends string>({ options, value, onChange, size = "default" }: Props<T>) {
  const colors = useThemeColors();
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const trackWidth = useSharedValue(0);
  const position = useSharedValue(index);

  useEffect(() => {
    position.value = withTiming(index, { duration: 220 });
  }, [index, position]);

  const count = options.length;
  const pillStyle = useAnimatedStyle(() => {
    const segment = Math.max(0, trackWidth.value - INSET * 2) / count;
    // Transforms are physical: in RTL the options run right to left.
    return { width: segment, transform: [{ translateX: position.value * segment * (I18nManager.isRTL ? -1 : 1) }] };
  });

  const compact = size === "compact";
  return (
    <GlassSurface
      accessibilityRole="tablist"
      radius={999}
      elevated={false}
      className={`flex-row ${compact ? "h-[40px]" : "h-[46px]"}`}
      style={{ padding: INSET }}
      onLayout={(e) => {
        trackWidth.value = e.nativeEvent.layout.width;
      }}
    >
      <Animated.View
        className="absolute rounded-full"
        style={[
          {
            start: INSET,
            top: INSET,
            bottom: INSET,
            // Same forest fill and sheen as the primary button, so the selection reads as a jewel in the glass.
            experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
            boxShadow: [
              { offsetX: 0, offsetY: 4, blurRadius: 10, spreadDistance: -2, color: colors.shadow },
              { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true },
            ],
          },
          pillStyle,
        ]}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            className="flex-1 items-center justify-center"
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.3}
              className={`px-2 ${compact ? "font-sans-medium text-[15px]" : "font-sans-semibold text-[18px]"} ${
                selected ? "text-on-brand" : "text-heading"
              }`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </GlassSurface>
  );
}
