import { Image } from "@/components/app-image";
import { useTranslation } from "react-i18next";
import { I18nManager, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, useReducedMotion, ZoomIn, ZoomOut } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { addDays, completionKey, type DateKey, type Task } from "@/lib/routine-schedule";
import type { Routine } from "@/lib/routines";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

import { formatLongDay, formatMonthDay, formatWeekday } from "./format";
import { ProgressRing } from "./progress-ring";

const RING = 74;

/**
 * Top of Home: the selected day at a glance, over the leaf photo. "Today's tasks" (or tomorrow's,
 * or Monday's) with the date, one status line that says what to do next, and the share done in a
 * ring. It is the day's only header and only progress, so the list below doesn't repeat them.
 * Future days show what is planned and no ring; while the day's data loads only the title shows.
 */
export function DaySummaryCard({
  date,
  today,
  tasks,
  routines,
  completed,
  overdueCount,
  hasRoutines,
}: {
  date: DateKey;
  today: DateKey;
  /** The day's tasks, or null while they load. */
  tasks: Task[] | null;
  routines: Routine[];
  completed: ReadonlySet<string>;
  /** Today's tasks left unticked past their reminder time. */
  overdueCount: number;
  hasRoutines: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // Text crossfades when the day or the status changes; the ring eases in and out.
  const fadeIn = reduceMotion ? undefined : FadeIn.duration(260);

  const relative =
    date === today
      ? "today"
      : date === addDays(today, 1)
        ? "tomorrow"
        : date === addDays(today, -1)
          ? "yesterday"
          : null;
  const title =
    relative === "today"
      ? t("schedule.dayTodayTitle")
      : relative === "tomorrow"
        ? t("schedule.dayTomorrowTitle")
        : relative === "yesterday"
          ? t("schedule.dayYesterdayTitle")
          : t("schedule.dayOtherTitle", { day: formatWeekday(date) });
  // The weekday is already in "Monday's tasks", so the date line leaves it out there.
  const dateLine = relative ? formatLongDay(date) : formatMonthDay(date);

  const total = tasks?.length ?? 0;
  const isDone = (task: Task) => completed.has(completionKey(task.routineId, date, task.slot));
  const done = tasks?.filter(isDone).length ?? 0;
  const next = tasks?.find((task) => !isDone(task));
  const nextRoutine = next && routines.find((r) => r.id === next.routineId);
  const future = date > today;

  let status: string | null = null;
  if (!hasRoutines) status = t("schedule.statusNoRoutine");
  else if (tasks === null) status = null;
  else if (total === 0) status = t("schedule.statusRest");
  else if (future) status = t("schedule.statusPlanned", { total });
  else if (done === total) status = t("schedule.statusAllDone");
  else if (overdueCount > 0) status = t("schedule.statusOverdue", { count: overdueCount });
  else if (nextRoutine && next)
    status = t("schedule.statusNext", { product: nextRoutine.productName, slot: t(`schedule.${next.slot}`) });

  const showRing = tasks !== null && total > 0 && !future;

  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={[
        title,
        formatLongDay(date),
        status,
        showRing ? t("schedule.todayProgress", { done, total }) : null,
      ]
        .filter(Boolean)
        .join(". ")}
      className="overflow-hidden rounded-[26px]"
      style={{ boxShadow: [{ offsetX: 0, offsetY: 12, blurRadius: 28, spreadDistance: -10, color: colors.shadow }] }}
    >
      <Image
        source={remoteImages.todayCard(width)}
        // Mirrored in Arabic, so the leaves stay on the side away from the text.
        // Pinned to every edge, so the photo still fills the card when its height changes.
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          width: "100%",
          height: "100%",
          transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined,
        }}
        contentFit="cover"
        contentPosition="right"
        cachePolicy="memory-disk"
        transition={200}
      />
      {/* Deep forest behind the text, fading out towards the leaves; darker overall in dark mode. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          experimental_backgroundImage: `linear-gradient(${I18nManager.isRTL ? 270 : 90}deg, rgba(3, 30, 15, 0.66) 0%, rgba(3, 30, 15, 0.3) 58%, rgba(3, 30, 15, 0) 100%)`,
        }}
      />
      <View pointerEvents="none" style={{ position: "absolute", inset: 0, backgroundColor: colors.photoScrim }} />
      <View pointerEvents="none" className="absolute inset-0 rounded-[26px] border border-white/20" />

      <View className="min-h-[156px] flex-row items-center gap-4 px-6 py-5">
        {/* No layout animation here: on Android it can keep the old height and clip a longer status. */}
        {/* Without the ring the text keeps clear of the bright leaves at the end. */}
        <View className="flex-1" style={showRing ? undefined : { paddingEnd: "32%" }}>
          <Animated.View key={date} entering={fadeIn}>
            {/* One line whatever the weekday ("Wednesday's", "mercredi", "الأربعاء"): long names shrink
                to fit instead of wrapping, so the card keeps the same height across the week. */}
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              className="text-left font-sans-semibold text-[22px] leading-[29px] text-on-photo"
            >
              {title}
            </Text>
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              className="mt-0.5 text-left font-sans-medium text-[14px] text-on-photo/90"
            >
              {dateLine}
            </Text>
          </Animated.View>
          {status && (
            <Animated.View key={status} entering={fadeIn}>
              <Text
                maxFontSizeMultiplier={1.2}
                numberOfLines={3}
                className="mt-3.5 text-left font-sans text-[16px] leading-[22px] text-on-photo"
              >
                {status}
              </Text>
            </Animated.View>
          )}
        </View>

        {showRing && (
          <Animated.View
            entering={
              reduceMotion ? undefined : ZoomIn.duration(280).withInitialValues({ transform: [{ scale: 0.85 }] })
            }
            exiting={reduceMotion ? undefined : ZoomOut.duration(180)}
          >
            <GlassSurface
              tone="photo"
              radius={(RING + 16) / 2}
              style={{ width: RING + 16, height: RING + 16, alignItems: "center", justifyContent: "center" }}
            >
              <ProgressRing
                size={RING}
                stroke={6}
                progress={done / total}
                color={colors.mark}
                trackColor={colors.accent}
              >
                <Animated.Text
                  key={`${done}/${total}`}
                  entering={fadeIn}
                  maxFontSizeMultiplier={1.1}
                  className="text-left font-sans-semibold text-[19px] text-heading"
                >
                  {`${done}/${total}`}
                </Animated.Text>
              </ProgressRing>
            </GlassSurface>
          </Animated.View>
        )}
      </View>
    </View>
  );
}
