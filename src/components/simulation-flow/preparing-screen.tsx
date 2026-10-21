import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Text, useWindowDimensions } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { remoteImages } from "@/lib/remote-images";
import { isActive, retrySimulation, type SimulationDto, useImageWidths, useSimulation } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";

import { alertFlowError } from "./flow-errors";
import type { JourneyKey, JourneyState } from "./journey-steps";
import { NotifyCapsule, useReadyNotification } from "./notify-ready";
import { SecondaryButton } from "./parts";
import { PreparingView } from "./preparing-view";

/**
 * Where the run is, from the server's status and frames only (no invented timings), as the four
 * steps of the timeline: skin analysis (the user's skin applied to the face: Day 0), product analysis
 * (the plan from the product's ingredients against the profile), the simulation (the generated days)
 * and the results, which the screen moves on to.
 */
function stepsOf(simulation: SimulationDto | null) {
  // Days locked behind Neem Plus (the free simulation's Day 30 and 60) aren't made in this run.
  const generated = simulation?.frames.filter((f) => f.day !== 0 && f.status !== "locked") ?? [];
  const ready = generated.filter((f) => f.status === "completed").length;
  const status = simulation?.status ?? "queued";
  const failed = status === "failed";
  const planned = simulation?.planned ?? false;
  const dayZeroReady = simulation?.dayZeroReady ?? false;
  const steps: { key: JourneyKey; state: JourneyState }[] = [
    { key: "skin", state: dayZeroReady ? "done" : failed ? "failed" : "active" },
    { key: "product", state: planned ? "done" : failed ? "failed" : dayZeroReady ? "active" : "waiting" },
    { key: "simulation", state: status === "completed" ? "done" : failed ? "failed" : planned ? "active" : "waiting" },
    { key: "results", state: status === "completed" ? "done" : "waiting" },
  ];
  return { steps, ready, total: generated.length };
}

/**
 * Preparing your simulation (design/ai-simulation-screen): the user's face and the product in their
 * neon rings, the pipeline's real steps as a timeline (polled every 2 s, and right away when the app
 * comes back to the foreground), and Notify me. Moves on to the timeline once the three days exist
 * (Neem Plus: once Day 90 does; the others fill in there), so nothing here costs a model call. Neem
 * Plus can go home while it runs. A failure keeps the finished days and offers to retry only the
 * missing ones.
 */
export function PreparingScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  // The skin-profile step loaded the face at full card width: the same URL comes from the cache.
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const api = useApi();
  const widths = useImageWidths();
  const draft = useFreeSimulationDraft();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const { simulation, error, replace } = useSimulation(simulationId);
  const [retrying, setRetrying] = useState(false);
  const notify = useReadyNotification(simulation?.id ?? null, simulation?.notifyWhenReady ?? false);

  // No going back while it runs: the step back would leave a run behind that the screen no longer
  // shows. No swipe-back (here, and on the flow around it when this is its first screen) and no
  // Android back button; Go home (Neem Plus) or leaving the app are the ways out.
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(() => {
      // The free flow already turns swipe-back off for all its screens; only /simulate needs it here.
      const parent = flow === "plus" ? navigation.getParent() : undefined;
      navigation.setOptions({ gestureEnabled: false });
      parent?.setOptions({ gestureEnabled: false });
      const back = BackHandler.addEventListener("hardwareBackPress", () => true);
      return () => {
        back.remove();
        parent?.setOptions({ gestureEnabled: true });
      };
    }, [navigation, flow]),
  );
  // Back to Home, closing the simulation flow; the run carries on and its result lands in History.
  const goHome = () => router.dismissTo("/home");

  // The free simulation goes one way: a missing simulation starts the flow over instead.
  const goBack = () =>
    flow === "free" ? router.replace("/free-simulation") : router.canGoBack() ? router.back() : router.replace(flowPath(flow, "relevance"));

  // On to the timeline (replacing this screen, so Back from the timeline skips the wait). Neem Plus
  // goes as soon as the result (Day 90) exists: Day 30 and 60 follow it and fill in on the viewer,
  // which says they're being made, so the wait here is one frame instead of the whole timeline.
  const resultReady =
    simulation?.status === "completed" || (flow === "plus" && !!simulation?.canSave && simulation.status !== "failed");
  useEffect(() => {
    if (resultReady && simulationId) router.replace({ pathname: flowPath(flow, "simulation"), params: { simulationId } });
  }, [resultReady, simulationId, flow]);

  const retry = async () => {
    if (!simulation) return;
    setRetrying(true);
    try {
      replace(await retrySimulation(api, simulation.id, widths));
    } catch (err) {
      alertFlowError(t, err, "retry-simulation");
    } finally {
      setRetrying(false);
    }
  };

  const { steps, ready, total } = stepsOf(simulation);
  const failed = simulation?.status === "failed";
  const running = !simulation || isActive(simulation.status);
  // The user's face with their skin (usually ready from the profile screen, and cached under the
  // same key, so it draws at once). Until it is, the face model's own photo (cached since step 1)
  // stands in, softly blurred so it doesn't read as the result; it's shown sharp only once it's
  // settled that there is no personalized face.
  const dayZero = simulation?.personalized ? (simulation.frames[0]?.url ?? null) : null;
  const showOriginal = !!simulation && !simulation.personalized && simulation.dayZeroReady;
  const placeholder = !dayZero && !showOriginal;
  const face = simulation
    ? dayZero
      ? { uri: dayZero, cacheKey: dayZero.split("?")[0] }
      : remoteImages.faceModel(simulation.faceModel.imagePath, viewport.width)
    : null;
  const productPhoto = draft.productPhoto?.uri ?? simulation?.product.imageUrl ?? null;
  const product = productPhoto ? { uri: productPhoto, cacheKey: productPhoto.split("?")[0] } : null;

  return (
    <PreparingView
      face={face}
      faceBlur={placeholder ? 6 : 0}
      product={product}
      // Hidden until the first status arrives, so it never shows a step that isn't true.
      steps={simulation ? steps : null}
      detail={running && ready > 0 && total > 1 ? t("preparing.daysReady", { ready, total }) : null}
      working={!failed && error !== "not_found"}
      // Neem Plus can go home while it runs (it lands in History); the free simulation goes one way.
      onGoHome={flow === "plus" ? goHome : undefined}
      bottom={
        failed ? (
          <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(220)} className="gap-3">
            <GlassSurface radius={22} className="px-5 py-4">
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] leading-[22px] text-foreground">
                {t(ready > 0 ? "preparing.partialFailure" : "preparing.failure")}
              </Text>
            </GlassSurface>
            {simulation.canRetry && <PrimaryButton label={t("simulationFlow.tryAgain")} onPress={() => void retry()} loading={retrying} />}
            {ready > 0 && (
              <SecondaryButton
                label={t("preparing.seeReadyDays")}
                onPress={() => router.replace({ pathname: flowPath(flow, "simulation"), params: { simulationId: simulation.id } })}
              />
            )}
            {!simulation.canRetry && ready === 0 && (
              // Nothing to show and no tries left: never a dead end. A failed simulation uses no
              // credit, so another product can be simulated with the same skin profile.
              <SecondaryButton
                label={t("preparing.tryAnotherProduct")}
                onPress={() => {
                  draft.setProductPhoto(null);
                  if (flow === "free") {
                    router.replace({ pathname: flowPath(flow, "scan"), params: { profileId: simulation.skinProfileId } });
                  } else {
                    router.replace("/scan-product");
                  }
                }}
              />
            )}
          </Animated.View>
        ) : error === "not_found" ? (
          <SecondaryButton label={t("freeSimulation.back")} onPress={goBack} />
        ) : simulation && running ? (
          // The bell asks for a push when it's ready, so the user can leave the app.
          <NotifyCapsule on={notify.on} onToggle={() => void notify.toggle()} />
        ) : null
      }
    />
  );
}
