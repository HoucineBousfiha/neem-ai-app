import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { FIRST_WEEKDAY } from "@/components/routine/routine-text";
import { DaySummaryCard } from "@/components/schedule/day-summary-card";
import { ProductShelf } from "@/components/schedule/product-shelf";
import { RoutineSlots } from "@/components/schedule/routine-slots";
import { WeekStrip } from "@/components/schedule/week-strip";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { clearTaskReminders } from "@/lib/notifications/reminders";
import {
  addDays,
  completionKey,
  completionSummary,
  dueTasks,
  type Task,
  toDateKey,
  weekOf,
} from "@/lib/routine-schedule";
import { useRoutineActions, useRoutines } from "@/lib/routines";
import { useThemeColors } from "@/theme/colors";

/**
 * Home is My Schedule: the user's whole skincare routine across products. One card heads the
 * selected day (its title, date, what to do next and the progress ring), so nothing below repeats
 * them; then the week (swipe or arrows), the day's Morning and Evening tasks, worked out from each
 * routine's own schedule, and every product's routine to edit, pause or resume.
 */
export default function Home() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const tabBarSpace = useTabBarSpace();
  // Opening the screen: blocks rise into place one after another, gently (none with Reduce Motion).
  const rise = (delay: number) =>
    reduceMotion
      ? undefined
      : FadeInDown.delay(delay)
          .duration(420)
          .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] });
  const today = toDateKey(new Date());
  const [selected, setSelected] = useState(today);
  const week = weekOf(selected, FIRST_WEEKDAY);
  const range = { from: week[0], to: week[6] };
  const { state, reload, replace } = useRoutines(range);
  const { setTask } = useRoutineActions();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  // Completions are only known for the week that was loaded; another week waits for its own.
  const loaded = state.status === "ready" && state.range.from === range.from ? state.data : null;
  const routines = state.status === "ready" ? state.data.routines : [];
  const completed = useMemo(
    () => new Set(loaded?.completions.map((c) => completionKey(c.routineId, c.date, c.slot)) ?? []),
    [loaded],
  );

  // The selected day's tasks, once its week's ticks are loaded.
  const selectedTasks = loaded ? dueTasks(routines, selected) : null;
  // Until the first load answers, assume there are routines, so the card doesn't flash "set one up".
  const hasRoutines = state.status !== "ready" || routines.length > 0;

  const toggle = async (task: Task, done: boolean) => {
    const key = completionKey(task.routineId, selected, task.slot);
    if (pending.has(key)) return; // one request per task at a time
    setPending((current) => new Set(current).add(key));
    try {
      // Updates the screen only once the server has the change.
      replace(await setTask(task.routineId, selected, task.slot, !done, range), range);
      // Done: no snoozed reminder for it later, and its reminder leaves the notification list.
      if (!done)
        void clearTaskReminders({
          routineId: task.routineId,
          date: selected,
          slot: task.slot,
        });
    } catch (err) {
      console.warn("Saving the task failed:", err);
      Alert.alert(t("schedule.taskFailedTitle"), t("schedule.taskFailed"), [{ text: t("schedule.ok") }]);
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  };

  let content;
  if (state.status === "loading") {
    content = <ActivityIndicator className="mt-10" />;
  } else if (state.status === "error") {
    content = <LoadError onRetry={() => void reload()} />;
  } else if (routines.length === 0) {
    content = <EmptySchedule />;
  } else {
    content = (
      <View className="gap-6">
        <Animated.View entering={rise(140)}>
          <WeekStrip
            days={week}
            selected={selected}
            today={today}
            status={(day) => (loaded ? completionSummary(dueTasks(routines, day), day, completed) : null)}
            onSelect={setSelected}
            // A functional update keeps this handler stable for the strip's swipe responder.
            onShiftWeek={(weeks) => setSelected((day) => addDays(day, weeks * 7))}
          />
        </Animated.View>
        {/* A day without tasks needs no list: the card above already says it's a rest day. */}
        {selectedTasks === null ? (
          <ActivityIndicator className="mt-6" />
        ) : selectedTasks.length > 0 ? (
          <Animated.View entering={rise(200)}>
            {/* Another day: its tasks fade in, rather than swapping in place. */}
            <Animated.View key={selected} entering={reduceMotion ? undefined : FadeIn.duration(240)}>
              <RoutineSlots
                date={selected}
                today={today}
                tasks={selectedTasks}
                routines={routines}
                completed={completed}
                pending={pending}
                onToggle={(task, done) => void toggle(task, done)}
              />
            </Animated.View>
          </Animated.View>
        ) : null}
        <Animated.View entering={rise(260)}>
          <ProductShelf routines={routines} />
        </Animated.View>
      </View>
    );
  }

  return (
    <TabScreen scrollsUnderTabBar>
      <ScrollView
        className="-mx-6 mt-5 flex-1"
        // Runs behind the floating tab bar; the last card still scrolls clear of it.
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: tabBarSpace + 16 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={rise(60)} className="mb-6">
          <DaySummaryCard
            date={selected}
            today={today}
            tasks={selectedTasks}
            routines={routines}
            completed={completed}
            hasRoutines={hasRoutines}
          />
        </Animated.View>
        {content}
      </ScrollView>
    </TabScreen>
  );
}

/** No routine yet: set one up for the saved simulation's product, or scan a product first. */
function EmptySchedule() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { savedSimulationAt } = useAccount();
  const hasSimulation = savedSimulationAt !== null;

  return (
    <GlassSurface radius={26} className="items-center px-6 py-8">
      <SymbolView name={{ ios: "calendar", android: "calendar_month" }} size={28} tintColor={colors.mark} />
      <Text
        maxFontSizeMultiplier={1.2}
        className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading"
      >
        {t("schedule.emptyTitle")}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted"
      >
        {t(hasSimulation ? "schedule.emptyBody" : "schedule.emptyNoSimulationBody")}
      </Text>
      <View className="mt-5">
        <PrimaryButton
          compact
          label={t(hasSimulation ? "schedule.setUp" : "schedule.scan")}
          onPress={() => router.push(hasSimulation ? "/routine-setup" : "/scan-product")}
        />
      </View>
    </GlassSurface>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <GlassSurface radius={26} className="items-center px-6 py-7">
      <Text maxFontSizeMultiplier={1.3} className="text-center font-sans text-[15px] leading-[22px] text-foreground">
        {t("schedule.loadFailed")}
      </Text>
      <View className="mt-4">
        <PrimaryButton compact label={t("schedule.retry")} onPress={onRetry} />
      </View>
    </GlassSurface>
  );
}
