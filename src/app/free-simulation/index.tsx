import { Image } from "@/components/app-image";
import { useAuth } from "@clerk/expo";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NeemMark } from "@/components/brand/neem-mark";
import { FaceLockSheet } from "@/components/free-simulation/face-lock-sheet";
import { FaceModelPicker, useFaceModelChoice } from "@/components/free-simulation/face-model-picker";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { PulseDots } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { faceCardWidth } from "@/lib/face-models";
import { readCheckpoint, writeCheckpoint } from "@/lib/free-flow-checkpoint";
import { type ResumeTarget, resumeTarget } from "@/lib/free-flow-resume";
import { remoteImages } from "@/lib/remote-images";
import { latestSkinProfile, listSimulations, loadSimulation, useImageWidths } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

const PADDING_X = STEP_PADDING_X;
/** How long resuming waits for the server before going on the checkpoint alone. */
const RESUME_WAIT_MS = 6000;

// Steps that show a simulation (made or being made): reopened even when a listing is linked.
const SIMULATION_STEPS: readonly string[] = ["preparing", "simulation", "timeline-summary", "routine-setup"];

/**
 * Free simulation, step 1: pick the face the simulation runs on. After a relaunch the flow reopens
 * where the user left it instead (see resumeTarget): the simulation once there is one (still
 * being made, failed with its retry, or its result, summary or routine setup), else the step the
 * device recorded (with the typed description, the product photo, the scan), else the skin
 * profile already described: the free flow goes one way and has one description.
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

  // Coming back to the flow (the app was closed): reopen the step the user was on. With a place to
  // go back to, step 1 stays hidden until it is decided, so it never flashes on the way.
  const { userId } = useAuth();
  const [checkpoint] = useState(() => (userId ? readCheckpoint(userId) : null));
  // Opened from Simulate on a marketplace product: that product, rather than where the flow was.
  const { listing } = useLocalSearchParams<{ listing?: string }>();
  const linked = typeof listing === "string" && listing.length > 0;
  const [resuming, setResuming] = useState(!!checkpoint?.step || linked);

  useEffect(() => {
    let cancelled = false;
    // A slow network never strands the user: past the wait, the checkpoint alone decides.
    const ask = <T,>(request: Promise<T>) =>
      Promise.race([request, new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), RESUME_WAIT_MS))]).catch((err) => {
        console.warn("Checking where the free simulation was failed:", err);
        return undefined;
      });
    (async () => {
      const cp = checkpoint ?? { step: null, params: {}, draft: null };
      const [openList, savedList] = await Promise.all([ask(listSimulations(api, "open", widths)), ask(listSimulations(api, "saved", widths))]);
      const open = openList && (openList[0] ?? null);
      const saved = savedList && (savedList[0] ?? null);
      // The checkpoint's simulation, when the server listed neither (it failed, or is gone).
      const cpSimulation = cp.params.simulationId;
      const checkpointSimulation = cpSimulation && open === null && saved === null ? await ask(loadSimulation(api, cpSimulation, widths)) : undefined;
      if (cancelled) return;

      let target: ResumeTarget | "profile" | null = resumeTarget({ open, saved, checkpointSimulation, checkpoint: cp });
      // A listing to simulate: a simulation already made or being made still comes first (the
      // free one is one simulation); otherwise the steps before the product, then its relevance.
      if (linked && target !== "profile" && !SIMULATION_STEPS.includes(target.step)) target = "profile";
      if (target === "profile") {
        // Nothing to reopen from the checkpoint: don't try it again on the way back here.
        if (userId && cp.step) writeCheckpoint(userId, { step: null, params: {} });
        // The skin was already described (the free simulation has one description): carry on from it.
        const profile = await ask(latestSkinProfile(api, true));
        if (cancelled) return;
        target = profile ? { step: profile.confirmed ? (linked ? "relevance" : "scan-product") : "skin-profile", params: { profileId: profile.id } } : null;
      }
      if (target) router.push({ pathname: `/free-simulation/${target.step}`, params: target.params } as Href);
      else setResuming(false);
    })().catch((err) => {
      console.warn("Resuming the free simulation failed:", err);
      if (!cancelled) setResuming(false);
    });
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

  if (resuming) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas">
        <Image
          source={remoteImages.welcomeLeaves(viewport)}
          style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
        {/* Only deciding which step to reopen (a moment): the mark breathes, no spinner. */}
        <View accessible accessibilityLabel={t("freeSimulation.resuming")} className="items-center gap-5">
          <NeemMark size={56} />
          <PulseDots />
        </View>
      </View>
    );
  }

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
