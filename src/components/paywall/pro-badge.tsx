import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

/** "Neem Plus" pill with a sparkle, above the paywall titles. */
export function ProBadge() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-accent/25 px-3 py-1.5 dark:bg-accent/40">
      <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={13} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[12px] uppercase tracking-[1px] text-mark">
        {t("paywall.badge")}
      </Text>
    </View>
  );
}
