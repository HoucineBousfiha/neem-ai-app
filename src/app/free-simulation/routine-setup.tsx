import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { RoutineSetupScreen } from "@/components/routine/routine-setup-screen";
import { FIRST_WEEKDAY } from "@/components/routine/routine-text";
import { useAccount } from "@/lib/account";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { DEFAULT_ROUTINE_CONFIG, toDateKey, weekOf } from "@/lib/routine-schedule";
import { simulationProduct, useRoutineActions } from "@/lib/routines";
import { useSimulation } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

/**
 * Free simulation, last step: after the timeline summary (the simulation is already in History),
 * set up how the simulated product will be used. Confirming or skipping both finish the free simulation (its save is
 * recorded either way) and land on My Schedule, which then shows the routine, or the way to set
 * one up later.
 */
export default function FreeSimulationRoutineSetup() {
  const colors = useThemeColors();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const { productPhoto } = useFreeSimulationDraft();
  const { finishFreeSimulation } = useAccount();
  const { createRoutine } = useRoutineActions();
  const { simulation } = useSimulation(simulationId);

  if (!simulation) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas">
        <ActivityIndicator color={colors.mark} />
      </View>
    );
  }
  const product = simulationProduct(simulation);

  return (
    <RoutineSetupScreen
      mode="create"
      product={product}
      photoUri={productPhoto?.uri ?? simulation.product.imageUrl}
      initialConfig={DEFAULT_ROUTINE_CONFIG}
      onSubmit={async (config) => {
        const today = toDateKey(new Date());
        const week = weekOf(today, FIRST_WEEKDAY);
        // Resolves once the routine is in the database; then Home (My Schedule) takes over.
        await createRoutine(product, config, today, { from: week[0], to: week[6] }, simulation.id);
        finishFreeSimulation();
      }}
      onSkip={finishFreeSimulation}
    />
  );
}
