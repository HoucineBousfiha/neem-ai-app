import { Text, View } from "react-native";

import { NeemMark } from "./neem-mark";

/**
 * Neem Plus lockup: the Plus symbol, "Neem", and "Plus" in Playfair italic, one weight lighter
 * and in honey (logo system, Neem Plus). A brand name, so it reads the same in every language and
 * never mirrors.
 */
export function NeemPlusLockup({ size = "md" }: { size?: "md" | "sm" }) {
  const text = size === "sm" ? "text-[24px] leading-[30px]" : "text-[30px] leading-[36px]";

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel="Neem Plus"
      className="flex-row items-center gap-2.5"
      style={{ direction: "ltr" }}
    >
      <NeemMark size={size === "sm" ? 34 : 42} plus />
      <View className="flex-row items-baseline gap-1.5">
        <Text maxFontSizeMultiplier={1} className={`font-display ${text} text-wordmark`}>
          Neem
        </Text>
        <Text maxFontSizeMultiplier={1} className={`font-display-italic ${text} text-plus-text`}>
          Plus
        </Text>
      </View>
    </View>
  );
}
