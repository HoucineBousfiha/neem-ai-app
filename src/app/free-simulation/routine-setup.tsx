import { router } from "expo-router";

import { RoutineSetupScreen } from "@/components/routine/routine-setup-screen";
import { FIRST_WEEKDAY } from "@/components/routine/routine-text";
import { useAccount } from "@/lib/account";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { DEFAULT_ROUTINE_CONFIG, toDateKey, weekOf } from "@/lib/routine-schedule";
import { simulatedProduct, useRoutineActions } from "@/lib/routines";

// Opened from a link or after a reload there is no history: go to the previous step instead.
const goBack = () => (router.canGoBack() ? router.back() : router.replace("/free-simulation/timeline-summary"));

/**
 * Free simulation, last step: after saving the timeline to history, set up how the product will be
 * used. Confirming or skipping both finish the free simulation (its save is recorded either way)
 * and land on My Schedule, which then shows the routine, or the way to set one up later.
 */
export default function FreeSimulationRoutineSetup() {
  const { productPhoto } = useFreeSimulationDraft();
  const { finishFreeSimulation } = useAccount();
  const { createRoutine } = useRoutineActions();
  const product = simulatedProduct();

  return (
    <RoutineSetupScreen
      mode="create"
      product={product}
      photoUri={productPhoto?.uri}
      initialConfig={DEFAULT_ROUTINE_CONFIG}
      onBack={goBack}
      onSubmit={async (config) => {
        const today = toDateKey(new Date());
        const week = weekOf(today, FIRST_WEEKDAY);
        // Resolves once the routine is in the database; then Home (My Schedule) takes over.
        await createRoutine(product, config, today, { from: week[0], to: week[6] });
        finishFreeSimulation();
      }}
      onSkip={finishFreeSimulation}
    />
  );
}
