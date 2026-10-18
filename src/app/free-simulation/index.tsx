import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FaceLockSheet } from "@/components/free-simulation/face-lock-sheet";
import { FaceModelPicker, useFaceModelChoice } from "@/components/free-simulation/face-model-picker";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { faceCardWidth } from "@/lib/face-models";
import { remoteImages } from "@/lib/remote-images";
import { isActive, latestSkinProfile, listSimulations, useImageWidths } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

const PADDING_X = STEP_PADDING_X;

/**
 * Free simulation, step 1: pick the face the simulation runs on. After a relaunch, a free
 * simulation that is still generating, finished but unsaved, or saved before routine setup opens
 * again instead; or, before any simulation, the skin profile already described (or the product
 * scan, once it was confirmed): the free flow goes one way and has one description.
 */
export default function ChooseModel() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const choice = useFaceModelChoice();
  const api = useApi();
  const widths = useImageWidths();
  // Continue first says the face stays the same for this simulation (and where to change it later).
  const [confirming, setConfirming] = useState(false);
  const chosen = choice.models.find((m) => m.id === choice.selection);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [open] = await listSimulations(api, "open", widths);
      if (cancelled) return;
      if (open) {
        // Still being made: the progress screen; once its result exists (e.g. while the days unlocked
        // with Neem Plus are made), the simulation itself.
        const pathname = isActive(open.status) && !open.canSave ? "/free-simulation/preparing" : "/free-simulation/simulation";
        router.push({ pathname, params: { simulationId: open.id } });
        return;
      }
      // Saved but the flow isn't finished (closed before routine setup): pick up from the summary.
      const [saved] = await listSimulations(api, "saved", widths);
      if (cancelled) return;
      if (saved) {
        router.push({ pathname: "/free-simulation/timeline-summary", params: { simulationId: saved.id } });
        return;
      }
      // The skin was already described (the free simulation has one description): carry on from it.
      const profile = await latestSkinProfile(api, true);
      if (cancelled || !profile) return;
      router.push(
        profile.confirmed
          ? { pathname: "/free-simulation/scan-product", params: { profileId: profile.id } }
          : { pathname: "/free-simulation/skin-profile", params: { profileId: profile.id } },
      );
    })()
      .catch((err) => console.warn("Checking for an open simulation failed:", err));
    return () => {
      cancelled = true;
    };
    // Once, when the flow opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = () => {
    setConfirming(false);
    // The skin-profile step shows this face full width: start downloading that size now.
    if (chosen) void Image.prefetch(remoteImages.faceModel(chosen.imagePath, viewport.width - PADDING_X * 2));
    if (choice.save()) router.push("/free-simulation/describe-skin");
  };

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <StepHeader title={t("chooseModel.title")} subtitle={t("chooseModel.subtitle")} />

        <View className="mt-5" style={{ paddingHorizontal: PADDING_X }}>
          <FaceModelPicker choice={choice} width={viewport.width - PADDING_X * 2} />
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
        <PrimaryButton
          label={t("chooseModel.continue")}
          onPress={() => setConfirming(true)}
          disabled={!choice.selection}
        />
      </View>

      {confirming && chosen && (
        <FaceLockSheet
          imagePath={chosen.imagePath}
          imageWidth={faceCardWidth(viewport.width - PADDING_X * 2)}
          onConfirm={next}
          onClose={() => setConfirming(false)}
        />
      )}
    </View>
  );
}
