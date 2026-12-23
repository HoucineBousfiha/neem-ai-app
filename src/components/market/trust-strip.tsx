import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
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
    <View className="flex-row gap-2">
      {items.map((item) => (
        <View key={item.key} className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-full px-2 py-2 ${GLASS_LITE}`}>
          <SymbolView name={item.icon} size={13} weight="semibold" tintColor={colors.mark} />
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className="shrink font-sans-medium text-[12px] text-heading">
            {t(`market.home.trust.${item.key}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}
