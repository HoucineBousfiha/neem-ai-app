import { Stack } from "expo-router";

import { FreeSimulationDraftProvider } from "@/lib/free-simulation-draft";

/**
 * The free simulation flow, shown to new accounts until their free credit is used.
 * Step 1 (index) is the choose-model screen; later steps join this stack.
 */
export default function FreeSimulationLayout() {
  return (
    <FreeSimulationDraftProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </FreeSimulationDraftProvider>
  );
}
