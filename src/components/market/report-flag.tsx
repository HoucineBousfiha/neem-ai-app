import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { openReport, type ReportTarget } from "@/lib/report";
import { useThemeColors } from "@/theme/colors";

/** Report, beside what it is about: a product's or shop's name, a review. */
export function ReportFlag({ target, className = "" }: { target: ReportTarget; className?: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(`report.titles.${target.kind}`)} hitSlop={10} className={`h-8 justify-center active:opacity-60 ${className}`} onPress={() => openReport(target)}>
      <View className="flex-row items-center gap-1.5">
        <SymbolView name={{ ios: "flag", android: "flag" }} size={13} tintColor={colors.foregroundMuted} />
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-foreground-muted">
          {t("report.link")}
        </Text>
      </View>
    </Pressable>
  );
}
