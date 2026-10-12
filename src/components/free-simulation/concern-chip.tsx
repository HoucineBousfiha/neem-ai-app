import { Pressable, Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";

/** Toggleable concern pill: frosted glass when off, forest when on. Grows to share its row with its neighbours. */
export function ConcernChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      className="max-w-full grow"
    >
      {({ pressed }) => (
        <View
          className={`h-[46px] items-center justify-center rounded-full px-[15px] ${
            selected ? "bg-brand" : GLASS_LITE
          }`}
          style={{ transform: [{ scale: pressed ? 0.97 : 1 }] }}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}
            className={`font-sans-medium text-[16px] ${selected ? "text-on-brand" : "text-heading"}`}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
