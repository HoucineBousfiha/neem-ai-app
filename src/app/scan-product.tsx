import { router } from "expo-router";
import { useState } from "react";

import { ProductScanner } from "@/components/scan/product-scanner";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { usePlus } from "@/lib/purchases";

// Opened from a link or after a reload there is nothing under it: land on Home instead.
const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));

/**
 * The Scan tab's camera, slid up over the app once the free simulation is done. Anyone can take
 * or pick a photo; using it starts a new simulation, so it needs Neem Plus. Without Plus the paywall
 * opens on top, and "Maybe later" comes back here with the photo still in place.
 */
export default function ScanProduct() {
  const isPro = usePlus();
  const [photo, setPhoto] = useState<ProductPhoto | null>(null);

  function continueWithPhoto() {
    if (!isPro) return router.push("/paywall");
    // Plus: hand the photo to product analysis once the simulation pipeline exists (PLAN.md M3/M4).
  }

  return <ProductScanner photo={photo} onPhotoChange={setPhoto} onClose={close} onUsePhoto={continueWithPhoto} />;
}
