import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { allowanceWhen } from "@/components/profile/simulation-allowance-meter";
import { ProductScanner } from "@/components/scan/product-scanner";
import { alertFlowError } from "@/components/simulation-flow/flow-errors";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { selectionHaptic } from "@/lib/haptics";
import { usePlus } from "@/lib/purchases";
import { flowPath } from "@/lib/simulation-flow";
import { simulateHref } from "@/lib/start-simulation";
import { fetchSimulationCheck } from "@/lib/use-simulation-allowance";
import { readTryLink } from "@/shared/marketplace/try-code";

// Opened from a link or after a reload there is nothing under it: land on Home instead.
const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));

/**
 * The camera, slid up over the app: photograph any product (or pick a photo) to see it on oneself,
 * once a day for everyone, more with Neem Plus. The photo goes on to the product analysis. It also
 * reads the QR code the website shows for a product, which needs no photo (PLAN.md 7.15).
 */
export default function ScanProduct() {
  const { t } = useTranslation();
  const api = useApi();
  const plus = usePlus();
  const [photo, setPhoto] = useState<ProductPhoto | null>(null);
  const [handedOver, setHandedOver] = useState(false);

  async function continueWithPhoto() {
    if (!photo) return;
    try {
      // Today's simulation is used, or simulations are paused for now: say so before reading the
      // product (paid) for a simulation that couldn't start. The server enforces it either way.
      const check = await fetchSimulationCheck(api).catch(() => null);
      if (check?.paused) {
        alerts.warning({ title: t("simulationFlow.errors.pausedTitle"), message: t("simulationFlow.errors.aiPaused") });
        return;
      }
      const allowance = check?.allowance;
      if (allowance && allowance.remaining === 0 && allowance.nextAt) {
        alerts.warning({
          title: t(plus ? "simulationFlow.errors.title" : "seeOnMe.usedTitle"),
          message: plus ? t("simulationFlow.errors.dailyLimitAt", { when: allowanceWhen(t, allowance.nextAt) }) : t("seeOnMe.usedBody"),
          action: plus ? undefined : { label: t("seeOnMe.more"), onPress: () => router.push("/paywall") },
        });
        return;
      }
      router.replace({
        pathname: flowPath("analysis"),
        params: { photoUri: photo.uri, photoWidth: String(photo.width), photoHeight: String(photo.height), photoSource: photo.source },
      });
    } catch (err) {
      alertFlowError(t, err, "scan-tab");
    }
  }

  return (
    <ProductScanner
      photo={photo}
      onPhotoChange={setPhoto}
      onClose={close}
      onUsePhoto={() => void continueWithPhoto()}
      // The website's QR code: its product is known, so straight to the questions about it.
      onCode={(text) => {
        const slug = readTryLink(text);
        if (!slug || handedOver) return;
        setHandedOver(true);
        selectionHaptic();
        router.replace(simulateHref(slug));
      }}
    />
  );
}
