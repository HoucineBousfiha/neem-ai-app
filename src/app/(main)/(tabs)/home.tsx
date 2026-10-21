import { router, useScrollToTop } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { FIRST_WEEKDAY } from "@/components/routine/routine-text";
import { DaySummaryCard } from "@/components/schedule/day-summary-card";
import { ProductShelf, useLatestSavedSimulation } from "@/components/schedule/product-shelf";
import { RoutineSlots } from "@/components/schedule/routine-slots";
import { ScheduleSkeleton, SlotsSkeleton } from "@/components/schedule/schedule-skeleton";
import { WeekStrip } from "@/components/schedule/week-strip";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { useSplashDone } from "@/components/splash/animated-splash";
import { TabScreen } from "@/components/tabs/tab-screen";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { ErrorState } from "@/components/states/error-state";
import { useAccount } from "@/lib/account";
import { clearTaskReminders } from "@/lib/notifications/reminders";
import {
  addDays,
  completionKey,
  completionSummary,
  dueTasks,
  type DateKey,
  overdueTasks,
  type Slot,
  type Task,
  toDateKey,
  weekOf,
} from "@/lib/routine-schedule";
import { simulationProduct, useRoutineActions, useRoutines } from "@/lib/routines";
import { useMinuteClock } from "@/lib/use-minute-clock";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/** How long a tapped row stays in its section before moving: its fill animation, then a beat. */
const PIN_MS = 900;

/**
 * Home is My Schedule: the user's whole skincare routine across products. One card heads the
 * selected day (its title, date, what to do next and the progress ring), so nothing below repeats
 * them; then the week (swipe or arrows), the day's Morning and Evening tasks, worked out from each
 * routine's own schedule, and every product's routine to edit, pause or resume.
 */
export default function Home() {
  const { t } = useTranslation();
  const tabBarSpace = useTabBarSpace();
  // Opening the screen: blocks rise into place one after another (none with Reduce Motion).
  const motion = useMotion();
  const rise = (delay: number) => motion.rise(delay);
  // A returning user's Home renders under the launch splash: its entrance waits for the splash to lift.
  const revealed = useSplashDone();
  // Ticks each minute: today's tasks become overdue a minute after their reminder time.
  const now = useMinuteClock();
  const today = toDateKey(now);
  const [selected, setSelected] = useState(today);
  const week = weekOf(selected, FIRST_WEEKDAY);
  const range = { from: week[0], to: week[6] };
  const { state, reload, patchCompletion } = useRoutines(range);
  const { setTask } = useRoutineActions();
  // Ticks shown before the server has them: the user's latest choice per task (instant buttons).
  const [intents, setIntents] = useState<ReadonlyMap<string, boolean>>(new Map());
  // The latest choice per task for the saving loop, and the tasks whose loop is running.
  const wanted = useRef(new Map<string, { routineId: string; date: DateKey; slot: Slot; completed: boolean }>());
  const saving = useRef(new Set<string>());
  // A ticked or unticked row stays where it is while its fill plays, then moves (to or from Overdue).
  const [pinned, setPinned] = useState<ReadonlyMap<string, boolean>>(new Map());
  // Tapping Home in the tab bar while already on Home glides back to the top.
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);

  // Completions are only known for the week that was loaded; another week waits for its own.
  const loaded = state.status === "ready" && state.range.from === range.from ? state.data : null;
  const routines = state.status === "ready" ? state.data.routines : [];
  const completed = useMemo(() => {
    const set = new Set(loaded?.completions.map((c) => completionKey(c.routineId, c.date, c.slot)) ?? []);
    for (const [key, done] of intents) {
      if (done) set.add(key);
      else set.delete(key);
    }
    return set;
  }, [loaded, intents]);

  // The selected day's tasks, once its week's ticks are loaded.
  const selectedTasks = loaded ? dueTasks(routines, selected) : null;
  // Today's tasks left unticked past their reminder time, shown in their own section on top.
  const overdue = new Set(
    selectedTasks
      ? overdueTasks(routines, selectedTasks, selected, today, now.getHours() * 60 + now.getMinutes(), completed).map((task) =>
          completionKey(task.routineId, selected, task.slot),
        )
      : [],
  );
  for (const [key, inOverdue] of pinned) {
    if (inOverdue) overdue.add(key);
    else overdue.delete(key);
  }
  // Until the first load answers, assume there are routines, so the card doesn't flash "set one up".
  const hasRoutines = state.status !== "ready" || routines.length > 0;

  const setIntent = (key: string, done: boolean | null) =>
    setIntents((current) => {
      const next = new Map(current);
      if (done === null) next.delete(key);
      else next.set(key, done);
      return next;
    });

  /**
   * Sends one task's latest choice until the server has it: one request at a time per task, so
   * quick taps (done, undone, done) end on the last one. Once saved, the tick joins the loaded week
   * and stops being an intent. If it can't be saved, the row goes back to what the server has.
   */
  const save = async (key: string) => {
    if (saving.current.has(key)) return; // the running loop picks up the new choice
    saving.current.add(key);
    let saved: boolean | null = null;
    let sent: { routineId: string; date: DateKey; slot: Slot; completed: boolean } | null = null;
    try {
      for (;;) {
        const want = wanted.current.get(key);
        if (!want || want.completed === saved) break;
        sent = want;
        await setTask(want.routineId, want.date, want.slot, want.completed);
        saved = want.completed;
        // Done: no snoozed reminder for it later, and its reminder leaves the notification list.
        if (saved) void clearTaskReminders({ routineId: want.routineId, date: want.date, slot: want.slot });
      }
      if (sent && saved !== null) patchCompletion(sent.routineId, sent.date, sent.slot, saved);
      wanted.current.delete(key);
      setIntent(key, null);
    } catch (err) {
      console.warn("Saving the task failed:", err);
      // What the server has now: the last choice saved, else what was loaded.
      if (sent && saved !== null) patchCompletion(sent.routineId, sent.date, sent.slot, saved);
      wanted.current.delete(key);
      setIntent(key, null);
      Alert.alert(t("schedule.taskFailedTitle"), t("schedule.taskFailed"), [{ text: t("schedule.ok") }]);
    } finally {
      saving.current.delete(key);
    }
  };

  // The row changes at once; the server catches up behind it.
  const toggle = (task: Task, done: boolean) => {
    const key = completionKey(task.routineId, selected, task.slot);
    const inOverdue = overdue.has(key);
    setPinned((current) => new Map(current).set(key, inOverdue));
    setTimeout(
      () =>
        setPinned((current) => {
          const next = new Map(current);
          next.delete(key);
          return next;
        }),
      PIN_MS,
    );
    wanted.current.set(key, { routineId: task.routineId, date: selected, slot: task.slot, completed: !done });
    setIntent(key, !done);
    void save(key);
  };

  let content;
  if (state.status === "loading") {
    content = <ScheduleSkeleton />;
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
          // Another week's ticks on their way: the task card's shape, not a spinner.
          <SkeletonGroup label={t("simulationFlow.loading")}>
            <SlotsSkeleton />
          </SkeletonGroup>
        ) : selectedTasks.length > 0 ? (
          <Animated.View entering={rise(200)}>
            {/* Another day: its tasks fade in, rather than swapping in place. */}
            <Animated.View key={selected} entering={motion.fadeIn}>
              <RoutineSlots
                date={selected}
                today={today}
                tasks={selectedTasks}
                routines={routines}
                completed={completed}
                overdue={overdue}
                onToggle={toggle}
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
      {revealed && (
        <ScrollView
          ref={scrollRef}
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
              overdueCount={[...overdue].filter((key) => !completed.has(key)).length}
              hasRoutines={hasRoutines}
            />
          </Animated.View>
          {content}
        </ScrollView>
      )}
    </TabScreen>
  );
}

/**
 * No routine yet: set one up for the latest saved simulation's product (named on the button), or scan
 * a product first. While that simulation is still loading, the button waits rather than guessing.
 */
function EmptySchedule() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { savedSimulationAt } = useAccount();
  const hasSimulation = savedSimulationAt !== null;
  const latest = useLatestSavedSimulation();
  const product = latest ? simulationProduct(latest) : null;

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
          label={latest && product?.name ? t("schedule.setUpFor", { product: product.name }) : t(hasSimulation ? "schedule.setUp" : "schedule.scan")}
          disabled={hasSimulation && !latest}
          onPress={() =>
            latest ? router.push({ pathname: "/routine-setup", params: { simulationId: latest.id } }) : router.push("/scan-product")
          }
        />
      </View>
    </GlassSurface>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return <ErrorState body={t("schedule.loadFailed")} onRetry={onRetry} />;
}
