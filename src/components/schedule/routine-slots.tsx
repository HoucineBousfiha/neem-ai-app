import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/routine/product-thumb";
import { productDetails } from "@/components/routine/routine-text";
import { completionKey, type DateKey, reminderOf, type Slot, SLOTS, type Task } from "@/lib/routine-schedule";
import { type Routine, routineImageSource } from "@/lib/routines";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

import { formatTime } from "./format";
import { WaterFill } from "./water-fill";

const THUMB = 44;
/** The check inside the ticked disc. */
const CHECK = 15;

/** Ticking fills the row in this long (fast, then settling); unticking drains it quicker. */
const FILL_MS = 460;
const DRAIN_MS = 300;
/** The text turns cream while the waterline passes it (shares of the fill). */
const TEXT_TURN = [0.35, 0.7];

const SLOT_ICON: Record<Slot, SymbolViewProps["name"]> = {
  morning: { ios: "sun.max", android: "light_mode" },
  evening: { ios: "moon", android: "dark_mode" },
};

/**
 * The selected day's tasks, in a Morning and an Evening section (only those with tasks). The
 * summary card above already gives the day, the count and the progress, so sections show only
 * what is specific to them: a "Done" mark once every task in them is ticked. Each row shows the
 * product and when its reminder goes off; the whole row ticks (at once: the save follows behind),
 * filling with forest like a glass of water, and future days can't be ticked. Today's tasks left
 * unticked past their reminder (`overdue`) leave their section for an Overdue one on top, and go
 * back once ticked.
 */
export function RoutineSlots({
  date,
  today,
  tasks,
  routines,
  completed,
  overdue,
  onToggle,
}: {
  date: DateKey;
  today: DateKey;
  tasks: Task[];
  routines: Routine[];
  completed: ReadonlySet<string>;
  /** Keys (completionKey) of the tasks shown in the Overdue section. */
  overdue: ReadonlySet<string>;
  onToggle: (task: Task, done: boolean) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const upcoming = date > today;
  const isOverdue = (task: Task) => overdue.has(completionKey(task.routineId, date, task.slot));
  const overdueTasks = tasks.filter(isOverdue);

  const rows = (list: Task[], late: boolean) =>
    list.map((task, i) => {
      const routine = routines.find((r) => r.id === task.routineId);
      if (!routine) return null;
      const key = completionKey(task.routineId, date, task.slot);
      return (
        <Animated.View key={key} entering={motion.fadeIn} exiting={motion.fadeOut} layout={motion.layout}>
          {/* Dividers are Views: border-s/e don't flip in Arabic. */}
          {i > 0 && <View className="mx-5 my-0.5 h-px bg-accent/25 dark:bg-glass-edge/50" />}
          <TaskRow
            routine={routine}
            slot={task.slot}
            done={completed.has(key)}
            upcoming={upcoming}
            overdue={late}
            onToggle={(isDone) => onToggle(task, isDone)}
          />
        </Animated.View>
      );
    });

  return (
    <View className="gap-5">
      {overdueTasks.length > 0 && (
        <Animated.View key="overdue" entering={motion.fadeIn} exiting={motion.fadeOut} layout={motion.layout}>
          <View className="mb-2.5 flex-row items-center gap-2.5 px-1">
            {/* Quiet, neutral glass for the clock and the count: the warm card below carries the attention. */}
            <View className={`h-[26px] w-[26px] items-center justify-center rounded-full ${GLASS_LITE}`}>
              <SymbolView name={{ ios: "clock", android: "schedule" }} size={13} weight="semibold" tintColor={colors.foregroundMuted} />
            </View>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.2}
              className="flex-1 text-left font-sans-semibold text-[18px] leading-[23px] text-heading"
            >
              {t("schedule.overdue")}
            </Text>
            <View className={`h-6 min-w-[26px] items-center justify-center rounded-full px-2 ${GLASS_LITE}`}>
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[13px] text-foreground-muted">
                {overdueTasks.length}
              </Text>
            </View>
          </View>
          <GlassSurface radius={16} className="py-1.5">
            {/* A warm glow washing in from the corner and a hairline amber rim: this card needs you. */}
            <View
              pointerEvents="none"
              className="absolute inset-0 rounded-[24px] border"
              style={{
                borderColor: `${colors.attention}38`,
                experimental_backgroundImage: `linear-gradient(135deg, ${colors.attention}24 0%, ${colors.attention}0A 45%, ${colors.attention}00 75%)`,
              }}
            />
            {rows(overdueTasks, true)}
          </GlassSurface>
        </Animated.View>
      )}
      {SLOTS.map((slot) => {
        const allSlotTasks = tasks.filter((task) => task.slot === slot);
        const slotTasks = allSlotTasks.filter((task) => !isOverdue(task));
        if (slotTasks.length === 0) return null;
        const allDone = allSlotTasks.every((task) => completed.has(completionKey(task.routineId, date, slot)));
        return (
          <Animated.View key={slot} layout={motion.layout}>
            <View className="mb-2.5 flex-row items-center gap-2 px-1">
              <SymbolView name={SLOT_ICON[slot]} size={18} tintColor={colors.mark} />
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.2}
                className="flex-1 text-left font-sans-semibold text-[18px] leading-[23px] text-heading"
              >
                {t(`schedule.${slot}`)}
              </Text>
              {allDone && !upcoming && (
                <Animated.View
                  entering={motion.pop()}
                  className="flex-row items-center gap-1"
                >
                  <SymbolView
                    name={{ ios: "checkmark.circle.fill", android: "check_circle" }}
                    size={15}
                    tintColor={colors.mark}
                  />
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-mark">
                    {t("schedule.statusDone")}
                  </Text>
                </Animated.View>
              )}
            </View>
            <GlassSurface radius={16} className="py-1.5">
              {rows(slotTasks, false)}
            </GlassSurface>
          </Animated.View>
        );
      })}
    </View>
  );
}

function TaskRow({
  routine,
  slot,
  done,
  upcoming,
  overdue,
  onToggle,
}: {
  routine: Routine;
  slot: Slot;
  done: boolean;
  upcoming: boolean;
  overdue: boolean;
  onToggle: (done: boolean) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const slotName = t(`schedule.${slot}`);
  // What the row adds to its section: when this product's reminder goes off, else what it is.
  // Overdue: the time of day and when it was due, since it no longer sits under its section.
  const detail = overdue
    ? t("schedule.overdueSince", { slot: slotName, time: formatTime(reminderOf(routine, slot) ?? 0) })
    : reminderOf(routine, slot) !== null
      ? t("schedule.reminderOn", { time: formatTime(reminderOf(routine, slot)!) })
      : productDetails({ brand: routine.productBrand, category: routine.productCategory }, t);
  const status = upcoming
    ? t("schedule.upcoming")
    : done
      ? t("schedule.statusDone")
      : overdue
        ? t("schedule.overdue")
        : t("schedule.statusPending");

  // 0 empty, 1 full: drives the water, the text and the check together. Animated only on change.
  const progress = useSharedValue(done ? 1 : 0);
  const shown = useRef(done);
  useEffect(() => {
    if (shown.current === done) return;
    shown.current = done;
    progress.value = reduceMotion
      ? withTiming(done ? 1 : 0, { duration: 160 })
      : done
        ? withTiming(1, { duration: FILL_MS, easing: Easing.out(Easing.cubic) })
        : withTiming(0, { duration: DRAIN_MS, easing: Easing.inOut(Easing.quad) });
  }, [done, reduceMotion, progress]);

  const nameStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, TEXT_TURN, [colors.heading, colors.onBrand]),
  }));
  const detailStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, TEXT_TURN, [overdue ? colors.attention : colors.foregroundMuted, `${colors.onBrand}C7`]),
  }));
  const pressedScale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressedScale.value }] }));

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled: upcoming }}
      accessibilityLabel={`${routine.productName}, ${slotName}, ${status}`}
      accessibilityHint={
        upcoming
          ? undefined
          : t(done ? "schedule.markNotDone" : "schedule.markDone", { product: routine.productName, slot: slotName })
      }
      disabled={upcoming}
      onPress={() => onToggle(done)}
      // A light press-in, so the tap is felt before the water rises.
      onPressIn={() => pressedScale.set(withTiming(0.98, { duration: 90 }))}
      onPressOut={() => pressedScale.set(withSpring(1, { damping: 14, stiffness: 320 }))}
    >
      {/* The row's own pill inside the glass card: the shape the water fills. */}
      <Animated.View className="mx-1.5 min-h-[70px] overflow-hidden rounded-[18px]" style={pressStyle}>
        {!upcoming && <WaterFill progress={progress} fade={reduceMotion} />}
        <View className="min-h-[70px] flex-row items-center gap-3.5 px-3.5 py-3">
          <ProductThumb imagePath={null} source={routineImageSource(routine, THUMB)} size={THUMB} radius={THUMB / 2} />
          <View className="flex-1">
            <Animated.Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={2}
              className="text-left font-sans-semibold text-[16px] leading-[21px]"
              style={nameStyle}
            >
              {routine.productName}
            </Animated.Text>
            {detail !== "" && (
              <Animated.Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                className="mt-0.5 text-left font-sans text-[13px]"
                style={detailStyle}
              >
                {detail}
              </Animated.Text>
            )}
          </View>
          {!upcoming && <CheckCircle done={done} progress={progress} overdue={overdue} />}
        </View>
      </Animated.View>
    </Pressable>
  );
}

/**
 * The row's check: an outlined circle that turns into a cream disc with a forest check as the row
 * fills (on the forest water, a forest disc would vanish), with a small pop when it is ticked
 * (only when it changes, not on first show; none with Reduce Motion).
 */
function CheckCircle({ done, progress, overdue = false }: { done: boolean; progress: SharedValue<number>; overdue?: boolean }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const shown = useRef(done);

  useEffect(() => {
    if (shown.current === done) return;
    shown.current = done;
    if (done && !reduceMotion)
      scale.value = withSequence(
        withTiming(1, { duration: FILL_MS * 0.55 }),
        withTiming(1.16, { duration: 110 }),
        withSpring(1, { damping: 12, stiffness: 260 }),
      );
  }, [done, reduceMotion, scale]);

  const circleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    // Overdue: an amber ring, a hint that this is the one to tick.
    borderColor: interpolateColor(progress.value, TEXT_TURN, [overdue ? `${colors.attention}B3` : `${colors.foregroundSubtle}99`, colors.onBrand]),
  }));
  // The cream disc and its check arrive once the water has reached the check.
  const fillStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0.45, 0.8], [0, 1], "clamp") }));

  return (
    <Animated.View className="h-[28px] w-[28px] items-center justify-center rounded-full border-2" style={circleStyle}>
      <Animated.View
        pointerEvents="none"
        className="absolute -inset-[2px] items-center justify-center rounded-full"
        style={[{ backgroundColor: colors.onBrand }, fillStyle]}
      >
        {/* 15 pt, heavy: a thinner, smaller check looks jagged against the forest fill. */}
        <SymbolView name={{ ios: "checkmark", android: "check" }} size={CHECK} weight="heavy" tintColor={colors.ctaForestDeep} />
      </Animated.View>
    </Animated.View>
  );
}
