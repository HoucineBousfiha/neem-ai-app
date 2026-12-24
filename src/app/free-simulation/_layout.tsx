import { useAuth } from "@clerk/expo";
import { Stack, useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect } from "react";
import { BackHandler } from "react-native";

import { CHECKPOINT_STEPS, type CheckpointParams, type CheckpointStep, writeCheckpoint } from "@/lib/free-flow-checkpoint";
import { ListingFromLink } from "@/components/simulation-flow/listing-from-link";
import { FreeSimulationDraftProvider } from "@/lib/free-simulation-draft";
import { SCREEN_TRANSITIONS } from "@/theme/transitions";

// Always enter the flow at step 1 (choose your model). Declared screens are listed first, so
// without this the first declared one (e.g. the simulation) would open instead.
export const unstable_settings = { initialRouteName: "index" };

/**
 * The free simulation flow, shown to new accounts until their free credit is used.
 * Step 1 (index) is the choose-model screen; later steps join this stack. The flow goes one way:
 * no swipe back and no Android back (screens show no back buttons), so the paid steps aren't
 * replayed. Where the user is, and what they entered, is kept on the device (free-flow-checkpoint),
 * so step 1 reopens the same place after the app was closed.
 */
export default function FreeSimulationLayout() {
  const { userId } = useAuth();

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => subscription.remove();
  }, []);

  return (
    <FreeSimulationDraftProvider persistFor={userId ?? null}>
      {userId && <StepRecorder userId={userId} />}
      <ListingFromLink />
      <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS, gestureEnabled: false }}>
        <Stack.Screen name="index" />
      </Stack>
    </FreeSimulationDraftProvider>
  );
}

const PREFIX = "/free-simulation/";

/**
 * Records each step the user reaches, with the ids its route carries. Step 1 is never recorded:
 * every launch opens there first, and it must not overwrite the place it is about to reopen.
 */
function StepRecorder({ userId }: { userId: string }) {
  const pathname = usePathname();
  const { profileId, scanId, simulationId } = useGlobalSearchParams<{ profileId?: string; scanId?: string; simulationId?: string }>();

  useEffect(() => {
    const step = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : null;
    if (!step || !(CHECKPOINT_STEPS as readonly string[]).includes(step)) return;
    const params: CheckpointParams = {};
    if (typeof profileId === "string" && profileId) params.profileId = profileId;
    if (typeof scanId === "string" && scanId) params.scanId = scanId;
    if (typeof simulationId === "string" && simulationId) params.simulationId = simulationId;
    writeCheckpoint(userId, { step: step as CheckpointStep, params });
  }, [userId, pathname, profileId, scanId, simulationId]);

  return null;
}
