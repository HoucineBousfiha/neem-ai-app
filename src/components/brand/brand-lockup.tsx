import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { NeemMark } from "./neem-mark";

/**
 * Horizontal Neem lockup: symbol + wordmark + tagline, proportioned like the logo system (the mark
 * is about 1.45× the wordmark size, the gap a quarter of the mark). `onPhoto` uses the reversed
 * cream version for photo backdrops. The lockup never mirrors: mark, then wordmark, in every
 * language. In RTL it sits at the start (right).
 */
export function BrandLockup({ tone = "default" }: { tone?: "default" | "onPhoto" }) {
  const { t, i18n } = useTranslation();
  const onPhoto = tone === "onPhoto";
  // Letter-spacing would break the joins between Arabic letters.
  const tracking = i18n.language.startsWith("ar") ? "" : "tracking-[2px]";

  return (
    <View className="flex-row items-center gap-3 self-start" style={{ direction: "ltr" }}>
      <NeemMark size={48} tone={onPhoto ? "reversed" : "auto"} />
      <View>
        <Text
          maxFontSizeMultiplier={1}
          className={`text-left font-display text-[30px] leading-[36px] tracking-[2px] ${onPhoto ? "text-on-photo" : "text-wordmark"}`}
        >
          NEEM
        </Text>
        <Text
          maxFontSizeMultiplier={1}
          className={`text-left font-sans-medium text-[10px] uppercase ${tracking} ${onPhoto ? "text-tagline-on-photo" : "text-tagline"}`}
        >
          {t("welcome.tagline")}
        </Text>
      </View>
    </View>
  );
}
