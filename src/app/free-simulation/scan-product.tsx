import { router } from "expo-router";

import { ProductScanner } from "@/components/scan/product-scanner";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";

// Opened from a link or after a reload there is no history: go to the previous step instead.
const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/free-simulation/skin-profile");

/** Free simulation, step 4: photograph the product (or pick a photo from the library). */
export default function ScanProduct() {
  const { productPhoto, setProductPhoto } = useFreeSimulationDraft();

  return (
    <ProductScanner
      photo={productPhoto}
      onPhotoChange={setProductPhoto}
      onBack={goBack}
      onClose={goBack}
      // Goes straight to the timeline for now; product analysis, relevance and the
      // preparing screen will sit in between once the simulation pipeline exists.
      onUsePhoto={() => router.push("/free-simulation/simulation")}
    />
  );
}
