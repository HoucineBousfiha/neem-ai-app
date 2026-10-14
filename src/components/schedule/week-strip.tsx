import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, PanResponder, Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { FIRST_WEEKDAY } from "@/components/routine/routine-text";
import { type DateKey, weekdayOf, weekOf } from "@/lib/routine-schedule";
import { useThemeColors } from "@/theme/colors";

import { formatDayNumber, formatLongDay, formatShortDay } from "./format";

/** How a day's tasks stand: nothing due, some left, or all done (unknown while loading). */
export type DayStatus = { total: number; done: number } | null;

// A horizontal drag this long changes the week.
const SWIPE_DISTANCE = 40;
const GAP = 6;
const CAPSULE_HEIGHT = 74;
const EASE = Easing.out(Easing.cubic);

/**
 * The week around the selected day. The header says which week it is in plain words ("This week",
 * "Next week"…, a date range further out), with previous/next and a way back to today; the row
 * also changes week with a swipe. Each day is a capsule: forest when selected, outlined when it is
 * today, with a small bar that fills as that day's tasks are ticked (no bar: nothing scheduled).
 * The forest pill glides to the tapped day, and a new week slides in from the side it comes from.
 * Rows follow the layout direction, so the week runs right to left in Arabic.
 */
export function WeekStrip({
  days,
  selected,
  today,
  status,
  onSelect,
  onShiftWeek,
}: {
  days: DateKey[];
  selected: DateKey;
  today: DateKey;
  status: (day: DateKey) => DayStatus;
  onSelect: (day: DateKey) => void;
  onShiftWeek: (weeks: number) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();

  // The forest pill: one view that glides under the selected capsule. Capsules share the row
  // equally, so its place follows from the row width (physical x, mirrored in Arabic).
  const [rowWidth, setRowWidth] = useState(0);
  const capsule = rowWidth > 0 ? (rowWidth - GAP * 6) / 7 : 0;
  const index = Math.max(0, days.indexOf(selected));
  const pillX = I18nManager.isRTL ? rowWidth - capsule - index * (capsule + GAP) : index * (capsule + GAP);
  const pillOffset = useSharedValue(pillX);
  const placed = useRef(false);
  useEffect(() => {
    if (capsule === 0) return;
    // First placement (and Reduce Motion) jumps; later selections glide.
    pillOffset.value = !placed.current || reduceMotion ? pillX : withTiming(pillX, { duration: 260, easing: EASE });
    placed.current = true;
  }, [pillX, capsule, reduceMotion, pillOffset]);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pillOffset.value }] }));

  // A new week slides in from the side it comes from: later weeks from the end, earlier from the start.
  const weekShift = useSharedValue(0);
  const weekFade = useSharedValue(1);
  const shownWeek = useRef(days[0]);
  useEffect(() => {
    const previous = shownWeek.current;
    shownWeek.current = days[0];
    if (previous === days[0] || reduceMotion) return;
    const later = days[0] > previous;
    weekShift.value = (later ? 1 : -1) * (I18nManager.isRTL ? -1 : 1) * 28;
    weekFade.value = 0.35;
    weekShift.value = withTiming(0, { duration: 280, easing: EASE });
    weekFade.value = withTiming(1, { duration: 280, easing: EASE });
  }, [days, reduceMotion, weekShift, weekFade]);
  const weekStyle = useAnimatedStyle(() => ({ opacity: weekFade.value, transform: [{ translateX: weekShift.value }] }));

  // Weeks between this one and today's, for the header label.
  const offset = Math.round(
    (Date.parse(days[0]) - Date.parse(weekOf(today, FIRST_WEEKDAY)[0])) / (7 * 24 * 60 * 60 * 1000),
  );
  const weekLabel =
    offset === 0
      ? t("schedule.weekThis")
      : offset === 1
        ? t("schedule.weekNext")
        : offset === -1
          ? t("schedule.weekLast")
          : t("schedule.weekRange", { from: formatShortDay(days[0]), to: formatShortDay(days[6]) });

  // Swipe towards the past (right in LTR, left in Arabic) for the previous week. Rebuilt only when
  // the handler changes, which Home keeps stable.
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Only clear horizontal drags: vertical scrolling of the page stays untouched.
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < SWIPE_DISTANCE) return;
          const towardsPast = I18nManager.isRTL ? g.dx < 0 : g.dx > 0;
          onShiftWeek(towardsPast ? -1 : 1);
        },
      }),
    [onShiftWeek],
  );

  return (
    <View>
      <View className="mb-3 flex-row items-center gap-2 px-1">
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          className="flex-1 text-left font-display text-[20px] leading-[26px] text-heading"
        >
          {weekLabel}
        </Text>
        {selected !== today && (
          <Pressable accessibilityRole="button" onPress={() => onSelect(today)} hitSlop={6}>
            {({ pressed }) => (
              <View
                className={`h-8 justify-center rounded-full px-3.5 ${GLASS_LITE}`}
                style={{ opacity: pressed ? 0.7 : 1 }}
              >
                <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[13px] text-mark">
                  {t("schedule.today")}
                </Text>
              </View>
            )}
          </Pressable>
        )}
        <GlassIconButton
          icon={{ ios: "chevron.left", android: "chevron_left" }}
          label={t("schedule.previousWeek")}
          size={32}
          directional
          onPress={() => onShiftWeek(-1)}
        />
        <GlassIconButton
          icon={{ ios: "chevron.right", android: "chevron_right" }}
          label={t("schedule.nextWeek")}
          size={32}
          directional
          onPress={() => onShiftWeek(1)}
        />
      </View>

      <Animated.View
        style={[{ flexDirection: "row", gap: GAP }, weekStyle]}
        accessibilityHint={t("schedule.weekSwipeHint")}
        onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
        {...pan.panHandlers}
      >
        {/* Same forest fill and sheen as the primary button: the selected day reads as a jewel. */}
        {capsule > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                top: 0,
                left: 0,
                width: capsule,
                height: CAPSULE_HEIGHT,
                borderRadius: 999,
                experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
                boxShadow: [
                  { offsetX: 0, offsetY: 6, blurRadius: 14, spreadDistance: -4, color: colors.shadow },
                  { offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true },
                ],
              },
              pillStyle,
            ]}
          />
        )}
        {days.map((day) => {
          const isSelected = day === selected;
          const isToday = day === today;
          const dayStatus = status(day);
          const hasTasks = dayStatus !== null && dayStatus.total > 0;
          const share = hasTasks ? dayStatus.done / dayStatus.total : 0;
          const label = hasTasks
            ? t("schedule.dayLabel", { date: formatLongDay(day), done: dayStatus.done, total: dayStatus.total })
            : t("schedule.dayLabelEmpty", { date: formatLongDay(day) });
          return (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={isToday ? `${t("schedule.today")}, ${label}` : label}
              onPress={() => onSelect(day)}
              className="flex-1"
            >
              {({ pressed }) => (
                <View
                  className={`h-[74px] items-center justify-center rounded-full ${
                    isSelected ? "" : isToday ? "border-[1.5px] border-mark bg-glass/55 dark:bg-glass/10" : GLASS_LITE
                  }`}
                  style={{ transform: [{ scale: pressed ? 0.95 : 1 }] }}
                >
                  <Text
                    maxFontSizeMultiplier={1.1}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    className={`px-0.5 font-sans-medium text-[11px] ${
                      isSelected ? "text-on-brand/85" : isToday ? "text-mark" : "text-foreground-muted"
                    }`}
                  >
                    {t(`weekdays.short.d${weekdayOf(day)}`)}
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.1}
                    className={`mt-0.5 font-sans-semibold text-[17px] ${isSelected ? "text-on-brand" : isToday ? "text-mark" : "text-heading"}`}
                  >
                    {formatDayNumber(day)}
                  </Text>
                  {/* The day's progress: fills as its tasks are ticked. */}
                  <View
                    className={`mt-1.5 h-[3px] w-[18px] overflow-hidden rounded-full ${
                      hasTasks ? (isSelected ? "bg-on-brand/30" : "bg-accent/45 dark:bg-glass-edge/20") : ""
                    }`}
                  >
                    {hasTasks && share > 0 && (
                      <View
                        className={`h-full rounded-full ${isSelected ? "bg-on-brand" : "bg-mark"}`}
                        style={{ width: `${Math.round(share * 100)}%` }}
                      />
                    )}
                  </View>
                </View>
              )}
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}
