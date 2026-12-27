import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { RoutineSetupScreen, RoutineSetupSkeleton } from "@/components/routine/routine-setup-screen";
import { FIRST_WEEKDAY, routineProduct } from "@/components/routine/routine-text";
import { ErrorScreen } from "@/components/states/error-state";
import { DEFAULT_ROUTINE_CONFIG, type RoutineConfig, toDateKey, weekOf, WEEKDAYS } from "@/lib/routine-schedule";
import { alerts } from "@/lib/alerts";
import { readyProductInput, useForgetReady, useReadyForRoutine } from "@/lib/routine-ready";
import { RoutineSaveTimeout, useRoutineActions, useRoutines } from "@/lib/routines";
import { askForReviewSoon } from "@/lib/review-prompt";

// Opened from a link or after a reload there is nothing under it: land on My Schedule instead.
const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));

function currentWeek() {
  const today = toDateKey(new Date());
  const week = weekOf(today, FIRST_WEEKDAY);
  return { today, range: { from: week[0], to: week[6] } };
}

/**
 * The routine setup screen: `?routineId=` edits that routine (and can pause or resume it);
 * `?product=` (a catalog product's id) adds one delivered to them. Without either there is no
 * product to set up: it says so rather than making one up.
 */
export default function RoutineSetup() {
  const { t } = useTranslation();
  const { routineId, product: productId } = useLocalSearchParams<{ routineId?: string; product?: string }>();
  const [{ today, range }] = useState(currentWeek);
  const { state, reload, replace } = useRoutines(range);
  const { createRoutine, updateRoutine } = useRoutineActions();
  const [pausing, setPausing] = useState(false);
  const ready = useReadyForRoutine(!!productId);
  const forgetReady = useForgetReady();
  const product = productId ? (ready.products.find((one) => one.productId === productId) ?? null) : null;

  if (state.status === "loading" || (state.status === "ready" && productId && !product && ready.status === "loading")) {
    return <RoutineSetupSkeleton />;
  }
  if (state.status !== "ready") {
    return <ErrorScreen body={t("routineSetup.loadFailed")} onRetry={() => void reload()} onBack={close} backLabel={t("routineSetup.back")} />;
  }

  const routines = state.data.routines;
  const routine = routines.find((r) => (routineId ? r.id === routineId : productId ? r.catalogProductId === productId : false));
  // A routine that doesn't exist, or a product that wasn't delivered to them.
  const notFound = <ErrorScreen reason="notFound" body={t(productId ? "routineReady.notDelivered" : "routineSetup.notFound")} onBack={close} backLabel={t("routineSetup.back")} />;
  if (routineId && !routine) return notFound;

  if (!routine) {
    if (!product) return notFound;
    return (
      <RoutineSetupScreen
        mode="create"
        product={readyProductInput(product)}
        initialConfig={DEFAULT_ROUTINE_CONFIG}
        onBack={close}
        onSubmit={async (config) => {
          await createRoutine(product.productId, config, today, range);
          forgetReady();
          // Its first day is today: My routine shows it.
          router.replace("/routine");
          askForReviewSoon();
        }}
        onSkip={close}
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
      (slow ? alerts.warning : alerts.error)({ title: t("schedule.taskFailedTitle"), message: t(slow ? "routineSetup.saveSlow" : "routineSetup.saveFailed") });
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
