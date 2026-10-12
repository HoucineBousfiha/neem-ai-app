import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import type { ProfileConcern } from "@/lib/skin-profile";
import { useThemeColors } from "@/theme/colors";

const DOT = { mild: "bg-severity-mild", moderate: "bg-severity-moderate", high: "bg-severity-high" } as const;

// Bars fill one after another, top to bottom, when the profile appears.
const FILL_DURATION_MS = 900;
const FILL_STAGGER_MS = 120;
const FILL_START_DELAY_MS = 250;

/** One concern of the skin profile: colored severity dot, name, severity, score and a filling score bar. */
export function ConcernRow({ item, index }: { item: ProfileConcern; index: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const name = t(`skinConcerns.${item.concern}`);
  const severity = t(`skinProfile.severity.${item.severity}`);

  const fill = useSharedValue(reduceMotion ? item.score : 0);
  useEffect(() => {
    fill.value = reduceMotion
      ? item.score
      : withDelay(
          FILL_START_DELAY_MS + index * FILL_STAGGER_MS,
          withTiming(item.score, { duration: FILL_DURATION_MS, easing: Easing.out(Easing.cubic) }),
        );
  }, [fill, item.score, index, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value}%` }));

  return (
    <View
      accessible
      accessibilityLabel={t("skinProfile.concernSummary", { concern: name, severity, score: item.score })}
      className="flex-row items-center gap-3 px-4 py-[10px]"
    >
      <View className={`h-[14px] w-[14px] rounded-full ${DOT[item.severity]}`} />

      <View className="flex-1">
        <View className="flex-row items-center">
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            className="flex-1 text-left font-sans-medium text-[15px] leading-[20px] text-heading"
          >
            {name}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="font-sans text-[12px] text-foreground-muted">
            {severity}
          </Text>
          <Text
            maxFontSizeMultiplier={1.3}
            className="w-[42px] text-right font-sans text-[12px] text-foreground-muted"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {item.score}%
          </Text>
        </View>
        <View className="mt-2 h-[4px] overflow-hidden rounded-full bg-accent/25 dark:bg-surface-muted">
          {/* In RTL the bar starts at the right, like the text. */}
          <Animated.View className={`h-full rounded-full ${DOT[item.severity]}`} style={fillStyle} />
        </View>
      </View>

      <SymbolView
        name={{ ios: "chevron.right", android: "chevron_right" }}
        size={12}
        weight="semibold"
        tintColor={colors.foregroundMuted}
        style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
      />
    </View>
  );
}
