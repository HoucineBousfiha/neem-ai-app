import { useEffect } from "react";
import { I18nManager, Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Smaller pill for settings rows; the default matches the choose-model tabs. */
  size?: "default" | "compact";
};

/** Pill segmented control; the forest pill slides to the selected option. */
export function SegmentedControl<T extends string>({ options, value, onChange, size = "default" }: Props<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const trackWidth = useSharedValue(0);
  const position = useSharedValue(index);

  useEffect(() => {
    position.value = withTiming(index, { duration: 220 });
  }, [index, position]);

  const count = options.length;
  const pillStyle = useAnimatedStyle(() => {
    const segment = trackWidth.value / count;
    // Transforms are physical: in RTL the options run right to left.
    return { transform: [{ translateX: position.value * segment * (I18nManager.isRTL ? -1 : 1) }] };
  });

  const compact = size === "compact";
  return (
    <View
      accessibilityRole="tablist"
      className={`flex-row rounded-full bg-accent/25 dark:bg-surface-muted ${compact ? "h-[38px]" : "h-[44px]"}`}
      onLayout={(e) => {
        trackWidth.value = e.nativeEvent.layout.width;
      }}
    >
      <Animated.View
        className="absolute bottom-0 top-0 rounded-full bg-brand"
        style={[{ start: 0, width: `${100 / count}%` }, pillStyle]}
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
    </View>
  );
}
