import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Text, View } from "react-native";

import { RoutineSetupScreen, RoutineSetupSkeleton, TextButton } from "@/components/routine/routine-setup-screen";
import { FIRST_WEEKDAY, routineProduct } from "@/components/routine/routine-text";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { DEFAULT_ROUTINE_CONFIG, type RoutineConfig, toDateKey, weekOf, WEEKDAYS } from "@/lib/routine-schedule";
import { routineForProduct, RoutineSaveTimeout, simulatedProduct, simulationProduct, useRoutineActions, useRoutines } from "@/lib/routines";
import { useSimulation } from "@/lib/simulation-client";

// Opened from a link or after a reload there is nothing under it: land on My Schedule instead.
const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));
// The end of a simulation (save → routine): back to Home, where the routine now shows on the schedule.
const finishSimulation = () => router.dismissTo("/home");

function currentWeek() {
  const today = toDateKey(new Date());
  const week = weekOf(today, FIRST_WEEKDAY);
  return { today, range: { from: week[0], to: week[6] } };
}

/**
 * The routine setup screen outside the free simulation: `?routineId=` edits that routine (and can
 * pause or resume it); `?simulationId=` sets one up for that simulation's product; without either,
 * for the saved free simulation's product (the "Skip for now" → "set up later" path). If that
 * product already has a routine, it is edited.
 */
export default function RoutineSetup() {
  const { t } = useTranslation();
  const { routineId, simulationId } = useLocalSearchParams<{ routineId?: string; simulationId?: string }>();
  const { simulation } = useSimulation(simulationId);
  const [{ today, range }] = useState(currentWeek);
  const { state, reload, replace } = useRoutines(range);
  const { createRoutine, updateRoutine } = useRoutineActions();
  const [pausing, setPausing] = useState(false);
  const sample = simulationId && simulation ? simulationProduct(simulation) : simulatedProduct();

  if (state.status === "loading" || (state.status === "ready" && simulationId && !simulation)) {
    return <RoutineSetupSkeleton />;
  }
  if (state.status !== "ready") {
    return (
      <View className="flex-1 items-center justify-center bg-canvas px-8">
        <Text className="mb-5 text-center font-sans text-[16px] text-foreground">{t("routineSetup.loadFailed")}</Text>
        <PrimaryButton compact label={t("routineSetup.retry")} onPress={() => void reload()} />
        <TextButton label={t("routineSetup.back")} onPress={close} />
      </View>
    );
  }

  const routines = state.data.routines;
  const routine = routineId ? routines.find((r) => r.id === routineId) : routineForProduct(routines, sample);
  if (routineId && !routine) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas px-8">
        <Text className="mb-5 text-center font-sans text-[16px] text-foreground">{t("routineSetup.notFound")}</Text>
        <PrimaryButton compact label={t("routineSetup.back")} onPress={close} />
      </View>
    );
  }

  if (!routine) {
    return (
      <RoutineSetupScreen
        mode="create"
        product={sample}
        photoUri={simulation?.product.imageUrl}
        initialConfig={DEFAULT_ROUTINE_CONFIG}
        onBack={close}
        onSubmit={async (config) => {
          await createRoutine(sample, config, today, range, simulation?.id);
          if (simulationId) finishSimulation();
          else close();
        }}
        onSkip={simulationId ? finishSimulation : close}
      />
    );
  }

  const initialConfig: RoutineConfig = {
    morning: routine.morning,
    evening: routine.evening,
    // "Every day" is no longer offered: an older daily routine opens as my schedule, every day selected.
    frequency: routine.frequency === "daily" ? "custom" : routine.frequency,
    weekdays: routine.frequency === "daily" ? [...WEEKDAYS] : routine.weekdays,
    morningReminder: routine.morningReminder,
    eveningReminder: routine.eveningReminder,
  };
  const paused = routine.status === "paused";

  const togglePause = async () => {
    setPausing(true);
    try {
      // The screen stays open; the reloaded routine shows its new state under the switch.
      replace(
        await updateRoutine(routine.id, { status: { status: paused ? "active" : "paused", on: today } }, range),
        range,
      );
      setPausing(false);
    } catch (err) {
      console.warn("Pausing the routine failed:", err);
      // A slow save may still land: say so, and reload so the screen shows what is really saved.
      const slow = err instanceof RoutineSaveTimeout;
      Alert.alert(t("schedule.taskFailedTitle"), t(slow ? "routineSetup.saveSlow" : "routineSetup.saveFailed"));
      if (slow) void reload();
      setPausing(false);
    }
  };

  return (
    <RoutineSetupScreen
      // Remount with the saved values when a different routine opens.
      key={routine.id}
      mode="edit"
      product={routineProduct(routine)}
      initialConfig={initialConfig}
      onBack={close}
      onSubmit={async (config) => {
        await updateRoutine(routine.id, { config }, range);
        close();
      }}
      status={{
        paused,
        busy: pausing,
        // The switch saves right away: on resumes the routine, off pauses it from today.
        onChange: () => void togglePause(),
      }}
    />
  );
}
