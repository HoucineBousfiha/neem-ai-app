import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "react-native";

import { allowanceWhen } from "@/components/profile/simulation-allowance-meter";
import { alertFlowError } from "@/components/simulation-flow/flow-errors";
import { PreScanSheet } from "@/components/scan/pre-scan-sheet";
import { ProductScanner } from "@/components/scan/product-scanner";
import { SkinProfileStrip } from "@/components/scan/skin-profile-strip";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { usePlus } from "@/lib/purchases";
import { fetchSimulationCheck } from "@/lib/use-simulation-allowance";
import { latestSkinProfile, useCurrentSkinProfile } from "@/lib/simulation-client";

// Opened from a link or after a reload there is nothing under it: land on Home instead.
const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));

/**
 * The Scan tab's camera, slid up over the app once the free simulation is done. Anyone can take
 * or pick a photo; using it starts a new simulation, so it needs Neem Plus. Without Plus the paywall
 * opens on top, and "Maybe later" comes back here with the photo still in place. With Plus the
 * photo goes on to product analysis with the latest confirmed skin profile (or, if there is none
 * yet, to describing the skin first). Over the camera, a "Ready to scan" sheet first shows the face
 * and skin profile the simulation will use, each changeable (skipped when there is no profile yet,
 * or once the user ticked "Don't show this again"). A card floating above the camera controls keeps
 * that face and skin in view, with "Update" to describe the skin again.
 */
export default function ScanProduct() {
  const { t } = useTranslation();
  const api = useApi();
  const isPro = usePlus();
  const { state: account } = useAccount();
  const [photo, setPhoto] = useState<ProductPhoto | null>(null);
  const profile = useCurrentSkinProfile();
  // "Ready to scan" shows over the camera until OK, unless the user chose not to see it again.
  const [sheetDone, setSheetDone] = useState(() => readPreferences().skipPreScan === true);

  // Accounts that skipped the free simulation have no face yet: a simulation needs one.
  function needsFace() {
    if (account.status !== "ready" || account.account.faceModelId) return false;
    Alert.alert(t("simulationFlow.chooseFaceTitle"), t("simulationFlow.chooseFaceBody"), [
      { text: t("simulation.cancel"), style: "cancel" },
      { text: t("simulationFlow.chooseFace"), onPress: () => router.push("/face-model") },
    ]);
    return true;
  }

  async function continueWithPhoto() {
    if (!isPro) return router.push("/paywall");
    if (!photo) return;
    if (needsFace()) return;
    const photoParams = {
      photoUri: photo.uri,
      photoWidth: String(photo.width),
      photoHeight: String(photo.height),
      photoSource: photo.source,
    };
    try {
      // The day's simulations are used, or simulations are paused for now: say so before analysing
      // the product (paid) for a simulation that couldn't start. The server enforces it either way.
      const [profile, check] = await Promise.all([latestSkinProfile(api), fetchSimulationCheck(api).catch(() => null)]);
      if (check?.paused) {
        Alert.alert(t("simulationFlow.errors.pausedTitle"), t("simulationFlow.errors.aiPaused"), [{ text: t("simulation.ok") }]);
        return;
      }
      const allowance = check?.allowance;
      if (allowance && allowance.remaining === 0 && allowance.nextAt) {
        Alert.alert(t("simulationFlow.errors.title"), t("simulationFlow.errors.dailyLimitAt", { when: allowanceWhen(t, allowance.nextAt) }), [
          { text: t("simulation.ok") },
        ]);
        return;
      }
      router.replace(
        profile
          ? { pathname: "/simulate/product-analysis", params: { ...photoParams, profileId: profile.id } }
          : { pathname: "/simulate/describe-skin", params: photoParams },
      );
    } catch (err) {
      alertFlowError(t, err, "scan-tab");
    }
  }

  // No profile yet: no sheet (describing the skin comes after the photo).
  const noProfile = profile.status === "ready" && profile.profile === null;
  const finishSheet = (skipNextTime: boolean) => {
    if (skipNextTime) writePreferences({ skipPreScan: true });
    setSheetDone(true);
  };

  return (
    <>
      <ProductScanner
        photo={photo}
        onPhotoChange={setPhoto}
        onClose={close}
        onUsePhoto={() => void continueWithPhoto()}
        // Above the controls: the face and skin this scan will be simulated on, with "Update".
        accessory={noProfile ? undefined : <SkinProfileStrip profile={profile} />}
      />
      {!sheetDone && !noProfile && <PreScanSheet profile={profile} onDone={finishSheet} />}
    </>
  );
}
