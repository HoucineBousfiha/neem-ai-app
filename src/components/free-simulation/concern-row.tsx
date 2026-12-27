import { SymbolView, type SymbolViewProps } from "expo-symbols";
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

import type { SkinConcern } from "@/lib/skin-concerns";
import type { ProfileConcern } from "@/lib/skin-profile";
import { useThemeColors } from "@/theme/colors";

const DOT = { mild: "bg-severity-mild", moderate: "bg-severity-moderate", high: "bg-severity-high" } as const;
// The icon's disc: the severity's color, softened.
const DISC = { mild: "bg-severity-mild/15", moderate: "bg-severity-moderate/20", high: "bg-severity-high/20" } as const;

/** A symbol for each concern, drawn in its severity's color. */
const ICONS: Record<SkinConcern, SymbolViewProps["name"]> = {
  acne: { ios: "circle.hexagongrid", android: "bubble_chart" },
  blackheads: { ios: "circle.dotted", android: "scatter_plot" },
  excess_oil: { ios: "drop", android: "water_drop" },
  dark_spots: { ios: "circle.lefthalf.filled", android: "contrast" },
  uneven_tone: { ios: "circle.lefthalf.striped.horizontal", android: "gradient" },
  redness: { ios: "flame", android: "local_fire_department" },
  dryness: { ios: "sun.max", android: "wb_sunny" },
  uneven_texture: { ios: "square.grid.3x3", android: "texture" },
  large_pores: { ios: "circle.grid.3x3", android: "grain" },
  dark_circles: { ios: "eye", android: "visibility" },
  puffiness: { ios: "eye.circle", android: "bedtime" },
  fine_lines: { ios: "lines.measurement.horizontal", android: "reorder" },
  flaking: { ios: "snowflake", android: "ac_unit" },
  dullness: { ios: "moon", android: "brightness_low" },
};

const SEVERITY_TINT = { mild: "severityMild", moderate: "severityModerate", high: "severityHigh" } as const;

// Bars fill one after another, top to bottom, when the profile appears.
const FILL_DURATION_MS = 900;
const FILL_STAGGER_MS = 120;
const FILL_START_DELAY_MS = 250;

/**
 * One concern of the skin profile: colored severity dot (or, with `icon`, the concern's symbol on a
 * disc of that color), name, severity, score and a filling score bar.
 */
export function ConcernRow({ item, index, icon = false }: { item: ProfileConcern; index: number; icon?: boolean }) {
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
      {icon ? (
        <View className={`h-9 w-9 items-center justify-center rounded-full ${DISC[item.severity]}`}>
          <SymbolView name={ICONS[item.concern]} size={17} weight="medium" tintColor={colors[SEVERITY_TINT[item.severity]]} />
        </View>
      ) : (
        <View className={`h-[14px] w-[14px] rounded-full ${DOT[item.severity]}`} />
      )}

      <View className="flex-1">
        <View className="flex-row items-center">
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            className="flex-1 text-left font-sans-medium text-[15px] leading-[20px] text-heading"
          >
            {name}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[12px] text-foreground-muted">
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
