import { router, useLocalSearchParams } from "expo-router";

import { ProductScanner } from "@/components/scan/product-scanner";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";

/**
 * Free simulation, step 4: photograph the product (or pick a photo from the library). The free
 * simulation goes one way, so there is no back or close here.
 */
export default function ScanProduct() {
  const { productPhoto, setProductPhoto, profile } = useFreeSimulationDraft();
  // The route carries the profile too, so the flow survives the draft being reset.
  const params = useLocalSearchParams<{ profileId?: string }>();
  const profileId = params.profileId ?? profile?.id;

  return (
    <ProductScanner
      photo={productPhoto}
      onPhotoChange={setProductPhoto}
      // Product analysis uploads and reads the photo, then relevance and the simulation follow.
      onUsePhoto={() =>
        router.push({ pathname: "/free-simulation/product-analysis", params: profileId ? { profileId } : {} })
      }
    />
  );
}
