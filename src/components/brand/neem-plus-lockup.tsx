import { Text, View } from "react-native";

import { NeemMark } from "./neem-mark";

/**
 * Neem Plus lockup: the Plus symbol (gold crescent and plus sign), "NEEM", and "Plus" in Playfair
 * italic, one weight lighter and in honey (logo system, Neem Plus). A brand name, so it reads the
 * same in every language and never mirrors.
 */
export function NeemPlusLockup({ size = "md", tone = "auto" }: { size?: "md" | "sm" | "xs"; tone?: "auto" | "onPhoto" }) {
  const text = size === "xs" ? "text-[21px] leading-[26px]" : size === "sm" ? "text-[24px] leading-[30px]" : "text-[30px] leading-[36px]";
  const mark = size === "xs" ? 28 : size === "sm" ? 34 : 42;
  // Over a dark photo (every appearance): the reversed symbol, cream "Neem", light honey "Plus".
  const onPhoto = tone === "onPhoto";

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel="Neem Plus"
      className={`flex-row items-center ${size === "xs" ? "gap-2" : "gap-2.5"}`}
      style={{ direction: "ltr" }}
    >
      <NeemMark size={mark} plus tone={onPhoto ? "reversed" : "auto"} />
      <View className="flex-row items-baseline gap-1.5">
        <Text maxFontSizeMultiplier={1} className={`text-left font-display ${text} tracking-[1.5px] ${onPhoto ? "text-on-photo" : "text-wordmark"}`}>
          NEEM
        </Text>
        <Text maxFontSizeMultiplier={1} className={`text-left font-display-italic ${text} ${onPhoto ? "text-plus-light" : "text-plus-text"}`}>
          Plus
        </Text>
      </View>
    </View>
  );
}
