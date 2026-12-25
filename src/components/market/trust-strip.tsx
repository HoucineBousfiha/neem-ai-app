import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

/** Why buying on Neem is safe: cash on delivery, the shop calls first, 7-day returns. */
export function TrustStrip() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const items = [
    { key: "cod", icon: { ios: "banknote", android: "payments" } },
    { key: "call", icon: { ios: "phone", android: "call" } },
    { key: "returns", icon: { ios: "arrow.uturn.backward", android: "undo" } },
  ] as const;
  return (
    <View className="flex-row justify-between gap-2 px-1">
      {items.map((item) => (
        <View key={item.key} className="shrink flex-row items-center gap-1.5">
          <SymbolView name={item.icon} size={14} weight="medium" tintColor={colors.mark} />
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className="text-left shrink font-sans-medium text-[12px] text-heading">
            {t(`market.home.trust.${item.key}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}
