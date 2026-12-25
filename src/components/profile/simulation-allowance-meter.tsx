import { SymbolView } from "expo-symbols";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { formatClock } from "@/components/schedule/format";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import type { SimulationAllowance } from "@/lib/simulation-allowance";
import { useThemeColors } from "@/theme/colors";

/** "at 14:32", or "tomorrow at 09:05" when the time falls on the next local day. */
export function allowanceWhen(t: TFunction, iso: string) {
  const at = new Date(iso);
  const time = formatClock(at);
  return at.toDateString() === new Date().toDateString() ? t("allowance.atToday", { time }) : t("allowance.atTomorrow", { time });
}

/**
 * Neem Plus's simulations for the next 24 hours: how many are used (the bar fills from the start
 * side, so it follows the reading direction), how many are left, and when the next one frees up.
 * Honey once all are used. `undefined` while it loads: a skeleton of the same shape. `explain`
 * adds how the 24 hours work (on the profile, where there is room for it).
 */
export function SimulationAllowanceMeter({ allowance, explain = false }: { allowance: SimulationAllowance | undefined; explain?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  if (!allowance) {
    return (
      <SkeletonGroup label={t("allowance.title")}>
        <Skeleton width="55%" height={14} />
        <Skeleton height={8} radius={4} className="mt-3" />
        <Skeleton width="70%" height={11} className="mt-2.5" />
      </SkeletonGroup>
    );
  }

  const { used, limit, remaining, nextAt } = allowance;
  const full = remaining === 0;
  const when = nextAt ? allowanceWhen(t, nextAt) : null;
  const status = full && when
    ? t("allowance.full", { when })
    : [t("allowance.left", { remaining, limit }), used > 0 && when ? t("allowance.next", { when }) : null].filter(Boolean).join(" · ");

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("allowance.label", { used, limit })}
      accessibilityValue={{ min: 0, max: limit, now: used }}
      accessibilityHint={status}
    >
      <View className="flex-row items-center gap-2">
        <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={15} tintColor={full ? colors.plusText : colors.mark} />
        <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[15px] text-heading">
          {t("allowance.title")}
        </Text>
        {/* Digits read the same way in every language: used / limit. */}
        <Text maxFontSizeMultiplier={1.3} className={`text-left font-sans-semibold text-[15px] ${full ? "text-plus-text" : "text-mark"}`} style={{ direction: "ltr" }}>
          {used}/{limit}
        </Text>
      </View>

      {/* One segment per simulation, filled from the start side (right in Arabic). */}
      <View className="mt-3 flex-row gap-1.5">
        {Array.from({ length: limit }, (_, i) => (
          <View
            key={i}
            className={`h-2 flex-1 rounded-full ${i < used ? (full ? "bg-plus-honey" : "bg-mark") : "bg-heading/10 dark:bg-heading/20"}`}
          />
        ))}
      </View>

      <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
        {status}
      </Text>
      {explain && (
        <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
          {t("allowance.rule", { limit })}
        </Text>
      )}
    </View>
  );
}
