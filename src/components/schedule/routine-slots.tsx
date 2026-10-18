import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Fragment, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/routine/product-thumb";
import { productDetails } from "@/components/routine/routine-text";
import { completionKey, type DateKey, reminderOf, type Slot, SLOTS, type Task } from "@/lib/routine-schedule";
import { type Routine, routineImageSource } from "@/lib/routines";
import { useThemeColors } from "@/theme/colors";

import { formatTime } from "./format";

const THUMB = 44;

const SLOT_ICON: Record<Slot, SymbolViewProps["name"]> = {
  morning: { ios: "sun.max", android: "light_mode" },
  evening: { ios: "moon", android: "dark_mode" },
};

/**
 * The selected day's tasks, in a Morning and an Evening section (only those with tasks). The
 * summary card above already gives the day, the count and the progress, so sections show only
 * what is specific to them: a "Done" mark once every task in them is ticked. Each row shows the
 * product and when its reminder goes off; the whole row ticks, and future days can't be ticked.
 */
export function RoutineSlots({
  date,
  today,
  tasks,
  routines,
  completed,
  pending,
  onToggle,
}: {
  date: DateKey;
  today: DateKey;
  tasks: Task[];
  routines: Routine[];
  completed: ReadonlySet<string>;
  pending: ReadonlySet<string>;
  onToggle: (task: Task, done: boolean) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const upcoming = date > today;

  return (
    <View className="gap-5">
      {SLOTS.map((slot) => {
        const slotTasks = tasks.filter((task) => task.slot === slot);
        if (slotTasks.length === 0) return null;
        const allDone = slotTasks.every((task) => completed.has(completionKey(task.routineId, date, slot)));
        return (
          <View key={slot}>
            <View className="mb-2.5 flex-row items-center gap-2 px-1">
              <SymbolView name={SLOT_ICON[slot]} size={18} tintColor={colors.mark} />
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.2}
                className="flex-1 text-left font-display text-[21px] leading-[27px] text-heading"
              >
                {t(`schedule.${slot}`)}
              </Text>
              {allDone && !upcoming && (
                <Animated.View
                  entering={reduceMotion ? undefined : FadeIn.duration(240)}
                  className="flex-row items-center gap-1"
                >
                  <SymbolView
                    name={{ ios: "checkmark.circle.fill", android: "check_circle" }}
                    size={15}
                    tintColor={colors.mark}
                  />
                  <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[13px] text-mark">
                    {t("schedule.statusDone")}
                  </Text>
                </Animated.View>
              )}
            </View>
            <GlassSurface radius={24} className="py-1">
              {slotTasks.map((task, i) => {
                const routine = routines.find((r) => r.id === task.routineId);
                if (!routine) return null;
                const key = completionKey(task.routineId, date, slot);
                return (
                  <Fragment key={key}>
                    {/* Dividers are Views: border-s/e don't flip in Arabic. */}
                    {i > 0 && <View className="mx-5 h-px bg-accent/25 dark:bg-glass-edge/50" />}
                    <TaskRow
                      routine={routine}
                      slot={slot}
                      done={completed.has(key)}
                      busy={pending.has(key)}
                      upcoming={upcoming}
                      onToggle={(isDone) => onToggle(task, isDone)}
                    />
                  </Fragment>
                );
              })}
            </GlassSurface>
          </View>
        );
      })}
    </View>
  );
}

function TaskRow({
  routine,
  slot,
  done,
  busy,
  upcoming,
  onToggle,
}: {
  routine: Routine;
  slot: Slot;
  done: boolean;
  busy: boolean;
  upcoming: boolean;
  onToggle: (done: boolean) => void;
}) {
  const { t } = useTranslation();
  const slotName = t(`schedule.${slot}`);
  // What the row adds to its section: when this product's reminder goes off, else what it is.
  const detail =
    reminderOf(routine, slot) !== null
      ? t("schedule.reminderOn", { time: formatTime(reminderOf(routine, slot)!) })
      : productDetails({ brand: routine.productBrand, category: routine.productCategory }, t);
  const status = upcoming ? t("schedule.upcoming") : done ? t("schedule.statusDone") : t("schedule.statusPending");

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, busy, disabled: upcoming || busy }}
      accessibilityLabel={`${routine.productName}, ${slotName}, ${status}`}
      accessibilityHint={
        upcoming
          ? undefined
          : t(done ? "schedule.markNotDone" : "schedule.markDone", { product: routine.productName, slot: slotName })
      }
      disabled={upcoming || busy}
      onPress={() => onToggle(done)}
    >
      {({ pressed }) => (
        <View className="min-h-[70px] flex-row items-center gap-3.5 px-5 py-3" style={{ opacity: pressed ? 0.7 : 1 }}>
          <View style={{ opacity: done ? 0.6 : 1 }}>
            <ProductThumb imagePath={null} source={routineImageSource(routine, THUMB)} size={THUMB} radius={THUMB / 2} />
          </View>
          <View className="flex-1">
            <Text
              maxFontSizeMultiplier={1.3}
              numberOfLines={2}
              className={`text-left font-sans-semibold text-[16px] leading-[21px] ${done ? "text-foreground-muted line-through" : "text-heading"}`}
            >
              {routine.productName}
            </Text>
            {detail !== "" && (
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted"
              >
                {detail}
              </Text>
            )}
          </View>
          {!upcoming && <CheckCircle done={done} busy={busy} />}
        </View>
      )}
    </Pressable>
  );
}

/**
 * The row's check: an outlined circle that fills forest with a check when ticked, with a small
 * pop as the fill fades in (only when it changes, not on first show; none with Reduce Motion).
 */
function CheckCircle({ done, busy }: { done: boolean; busy: boolean }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(done ? 1 : 0);
  const scale = useSharedValue(1);
  const shown = useRef(done);

  useEffect(() => {
    if (shown.current === done) return;
    shown.current = done;
    if (reduceMotion) {
      fill.value = done ? 1 : 0;
      return;
    }
    fill.value = withTiming(done ? 1 : 0, { duration: 180 });
    if (done)
      scale.value = withSequence(withTiming(1.16, { duration: 110 }), withSpring(1, { damping: 12, stiffness: 260 }));
  }, [done, reduceMotion, fill, scale]);

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));

  return (
    <Animated.View
      className="h-[28px] w-[28px] items-center justify-center rounded-full border-2 border-foreground-subtle/60"
      style={circleStyle}
    >
      <Animated.View
        pointerEvents="none"
        className="absolute -inset-[2px] items-center justify-center rounded-full bg-brand dark:bg-mark"
        style={fillStyle}
      >
        <SymbolView name={{ ios: "checkmark", android: "check" }} size={13} weight="bold" tintColor={colors.canvas} />
      </Animated.View>
      {busy && <ActivityIndicator size="small" color={done ? colors.canvas : colors.mark} />}
    </Animated.View>
  );
}
