import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { bestBar, chartTop, formatMad, type MarketLocale, type SalesBar, type SalesPeriod } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

const HEIGHT = 148;

/** One bar a day (or a week). The line above reads the bar touched, the best one until then. Runs from the reading side. */
export function SalesChart({ bars, period, locale, dayName }: { bars: SalesBar[]; period: SalesPeriod; locale: MarketLocale; dayName: (day: string) => string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [touched, setTouched] = useState<number | null>(null);
  const best = bestBar(bars);
  const top = chartTop(Math.max(...bars.map((bar) => bar.amount)));
  const weekly = period === "quarter";
  const at = touched ?? best;
  const shown = at === null ? null : bars[at]!;
  const read = (bar: SalesBar) => `${dayName(bar.day)}, ${formatMad(bar.amount, locale)}`;
  return (
    <View>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
        {t(weekly ? "market.sellerSales.byWeek" : "market.sellerSales.byDay")}
      </Text>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="mt-1 min-h-[20px] text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
        {shown === null
          ? ""
          : touched === null
            ? t(weekly ? "market.sellerSales.bestWeek" : "market.sellerSales.bestDay", { day: dayName(shown.day), amount: formatMad(shown.amount, locale) })
            : read(shown)}
      </Text>
      <View className="mt-3" style={{ height: HEIGHT + 16 }}>
        {[1, 0.5].map((part) => (
          <View key={part} pointerEvents="none" className="absolute inset-x-0" style={{ top: 16 + HEIGHT * (1 - part) - 16 }}>
            <Text maxFontSizeMultiplier={1} className="h-4 text-left font-sans text-[11px] leading-[14px] text-foreground-muted">
              {part === 1 ? formatMad(top, locale).replace(/,00/, "") : ""}
            </Text>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.cardEdge }} />
          </View>
        ))}
        <View className="absolute inset-x-0 bottom-0 flex-row" style={{ height: HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          {bars.map((bar, index) => (
            <Pressable
              key={bar.day}
              accessibilityRole="button"
              accessibilityState={{ selected: index === touched }}
              accessibilityLabel={read(bar)}
              onPressIn={() => setTouched(index)}
              className="flex-1 items-center justify-end"
              style={{ paddingHorizontal: 1 }}
            >
              <View
                style={{
                  width: "100%",
                  maxWidth: 24,
                  height: bar.amount > 0 ? Math.max(3, (bar.amount / top) * HEIGHT) : 0,
                  backgroundColor: colors.mark,
                  opacity: touched === null || index === touched ? 1 : 0.4,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </Pressable>
          ))}
        </View>
      </View>
      <View className="mt-1.5 flex-row justify-between">
        {[bars[0]!, bars.at(-1)!].map((bar) => (
          <Text key={bar.day} maxFontSizeMultiplier={1.1} className="text-left font-sans text-[12px] text-foreground-muted">
            {dayName(bar.day)}
          </Text>
        ))}
      </View>
    </View>
  );
}
