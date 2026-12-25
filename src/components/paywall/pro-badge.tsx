import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { palette } from "@/theme/colors";

/** "Neem Plus" pill (logo system, Neem Plus badge): deep forest with a honey plus, in both themes. */
export function ProBadge() {
  const { t } = useTranslation();

  return (
    <View className="h-7 flex-row items-center gap-1.5 rounded-full bg-plus-deep px-3">
      <Svg width={12} height={12} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
        <Path d="M12 4v16M4 12h16" stroke={palette.dark.plusHoney} strokeWidth={3.5} strokeLinecap="round" />
      </Svg>
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[12px] uppercase tracking-[1px] text-plus-light">
        {t("paywall.badge")}
      </Text>
    </View>
  );
}
