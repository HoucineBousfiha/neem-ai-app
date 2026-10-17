import { Stack, useGlobalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";

import { FreeSimulationDraftProvider, type ProductPhoto, useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { SCREEN_TRANSITIONS } from "@/theme/transitions";

/**
 * Simulations after the free one (Neem Plus), started from the Scan tab's camera: the same steps as
 * the free simulation, from the product photo on (or from describing the skin, the first time).
 * Also hosts saved simulations reopened from History.
 */
export default function SimulateLayout() {
  return (
    <FreeSimulationDraftProvider>
      <PhotoFromCamera />
      <Stack screenOptions={{ headerShown: false, ...SCREEN_TRANSITIONS }} />
    </FreeSimulationDraftProvider>
  );
}

/** The Scan tab's camera hands its photo over in the URL; it becomes the flow's product photo. */
function PhotoFromCamera() {
  const { photoUri, photoWidth, photoHeight, photoSource } = useGlobalSearchParams<{
    photoUri?: string;
    photoWidth?: string;
    photoHeight?: string;
    photoSource?: ProductPhoto["source"];
  }>();
  const { setProductPhoto } = useFreeSimulationDraft();
  const taken = useRef<string | null>(null);

  useEffect(() => {
    if (!photoUri || taken.current === photoUri) return;
    taken.current = photoUri;
    setProductPhoto({
      uri: photoUri,
      width: Number(photoWidth) || 0,
      height: Number(photoHeight) || 0,
      source: photoSource === "library" ? "library" : "camera",
    });
  }, [photoUri, photoWidth, photoHeight, photoSource, setProductPhoto]);

  return null;
}
