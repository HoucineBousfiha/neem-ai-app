import { Stack } from "expo-router";
import { useEffect } from "react";
import { BackHandler } from "react-native";

import { FreeSimulationDraftProvider } from "@/lib/free-simulation-draft";
import { SCREEN_TRANSITIONS } from "@/theme/transitions";

// Always enter the flow at step 1 (choose your model). Declared screens are listed first, so
// without this the first declared one (e.g. the simulation) would open instead.
export const unstable_settings = { initialRouteName: "index" };

/**
 * The free simulation flow, shown to new accounts until their free credit is used.
 * Step 1 (index) is the choose-model screen; later steps join this stack. The flow goes one way:
 * no swipe back and no Android back (screens show no back buttons), so the paid steps aren't
 * replayed.
 */
export default function FreeSimulationLayout() {
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => subscription.remove();
  }, []);

  return (
    <FreeSimulationDraftProvider>
      <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS, gestureEnabled: false }}>
        <Stack.Screen name="index" />
      </Stack>
    </FreeSimulationDraftProvider>
  );
}
