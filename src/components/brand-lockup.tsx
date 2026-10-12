import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * Neem mark + wordmark + tagline. `onPhoto` switches to cream for photo backdrops.
 * The lockup never mirrors: mark, then wordmark, in every language. In RTL it sits at the start (right).
 */
export function BrandLockup({ tone = "default" }: { tone?: "default" | "onPhoto" }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const textColor = tone === "onPhoto" ? "text-on-photo" : "text-heading";

  return (
    <View className="flex-row items-center gap-3 self-start" style={{ direction: "ltr" }}>
      <Image
        source={remoteImages.logoMark()}
        style={{ width: 50, height: 48 }}
        tintColor={tone === "onPhoto" ? colors.onPhoto : colors.mark}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
      <View>
        <Text maxFontSizeMultiplier={1} className={`text-left font-display text-[33px] leading-[36px] ${textColor}`}>Neem</Text>
        <Text maxFontSizeMultiplier={1} className={`text-left font-sans-medium text-[11px] tracking-[0.2px] ${textColor}`}>
          {t("welcome.tagline")}
        </Text>
      </View>
    </View>
  );
}
