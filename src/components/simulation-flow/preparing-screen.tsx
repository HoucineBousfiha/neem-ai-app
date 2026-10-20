import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/routine/product-thumb";
import { ProgressRing } from "@/components/schedule/progress-ring";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { PulseDots } from "@/components/skeleton/skeleton";
import { useApi } from "@/lib/api";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { remoteImages } from "@/lib/remote-images";
import { isActive, retrySimulation, type SimulationDto, useImageWidths, useSimulation } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import { useThemeColors } from "@/theme/colors";

import { alertFlowError } from "./flow-errors";
import { NotifyReady } from "./notify-ready";
import { SecondaryButton } from "./parts";

const PORTRAIT = 168;

type StepState = "done" | "active" | "waiting" | "failed";

/** Where the run is, from the server's status and frames only: no invented timings. */
function stepsOf(simulation: SimulationDto | null) {
  // Days locked behind Neem Plus (the free simulation's Day 30 and 60) aren't made in this run.
  const generated = simulation?.frames.filter((f) => f.day !== 0 && f.status !== "locked") ?? [];
  const ready = generated.filter((f) => f.status === "completed").length;
  const status = simulation?.status ?? "queued";
  const planned = simulation?.planned ?? false;
  const dayZeroReady = simulation?.dayZeroReady ?? false;
  const steps: { key: "analyzing" | "personalizing" | "matching" | "generating"; state: StepState }[] = [
    { key: "analyzing", state: "done" },
    { key: "personalizing", state: dayZeroReady ? "done" : status === "failed" ? "failed" : "active" },
    { key: "matching", state: planned ? "done" : status === "failed" ? "failed" : dayZeroReady ? "active" : "waiting" },
    {
      key: "generating",
      state: status === "completed" ? "done" : status === "failed" ? "failed" : planned ? "active" : "waiting",
    },
  ];
  // The ring: the product is read, Day 0 made, the plan made, and each finished day adds a share.
  const progress = (1 + (dayZeroReady ? 1 : 0) + (planned ? 1 : 0) + ready / Math.max(generated.length, 1)) / 4;
  return { steps, ready, total: generated.length, progress };
}

/**
 * Preparing your simulation: the chosen face with the product, and the pipeline's real steps
 * (polled every 2 s, and right away when the app comes back to the foreground). Moves on to the
 * timeline once the three days exist (Neem Plus: once Day 90 does; the others fill in there). A failure keeps the finished days and offers to retry only
 * the missing ones.
 */
export function PreparingScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // The skin-profile step loaded the face at full card width: the same URL comes from the cache.
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const api = useApi();
  const widths = useImageWidths();
  const draft = useFreeSimulationDraft();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const { simulation, error, replace } = useSimulation(simulationId);
  const [retrying, setRetrying] = useState(false);
  // The bell's state, for the line that says what happens if the user leaves.
  const [notifyOn, setNotifyOn] = useState(false);
  const notifyRequested = simulation?.notifyWhenReady ?? false;
  const [seenRequest, setSeenRequest] = useState(false);
  if (notifyRequested && !seenRequest) {
    setSeenRequest(true);
    setNotifyOn(true);
  }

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

  const { steps, ready, total, progress } = stepsOf(simulation);
  const failed = simulation?.status === "failed";
  const running = !simulation || isActive(simulation.status);
  // The user's face with their skin (usually ready from the profile screen, and cached under the
  // same key, so it draws at once). Until it is, the face model's own photo (cached since step 1)
  // stands in, softly blurred so it doesn't read as the result; it's shown sharp only once it's
  // settled that there is no personalized face.
  const dayZero = simulation?.personalized ? (simulation.frames[0]?.url ?? null) : null;
  const showOriginal = !!simulation && !simulation.personalized && simulation.dayZeroReady;
  const placeholder = !dayZero && !showOriginal;

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />

      <View className="flex-1" style={{ paddingTop: insets.top + 4 }}>
        {/* No way back from here: the run is under way on the server (Go home leaves it running). */}
        <StepHeader title={t("preparing.title")} subtitle={t("preparing.subtitle")} />

        <View className="flex-1 items-center justify-center" style={{ paddingHorizontal: STEP_PADDING_X }}>
          <View style={{ width: PORTRAIT + 28, height: PORTRAIT + 28 }} className="items-center justify-center">
            <ProgressRing size={PORTRAIT + 28} stroke={3} progress={progress} color={colors.mark} trackColor={colors.accent}>
              <View className="overflow-hidden rounded-full bg-surface-muted" style={{ width: PORTRAIT, height: PORTRAIT }}>
                {simulation && (
                  <Image
                    source={dayZero ? { uri: dayZero, cacheKey: dayZero.split("?")[0] } : remoteImages.faceModel(simulation.faceModel.imagePath, viewport.width - STEP_PADDING_X * 2)}
                    blurRadius={placeholder ? 6 : 0}
                    accessibilityLabel={t("skinProfile.faceLabel")}
                    style={{ width: PORTRAIT, height: PORTRAIT }}
                    contentFit="cover"
                    // Head and shoulders of the portrait, centered on the face.
                    contentPosition={{ top: "18%", left: "50%" }}
                    transition={200}
                    priority="high"
                    cachePolicy="memory-disk"
                  />
                )}
              </View>
            </ProgressRing>
            {/* The product, tucked against the portrait's lower end corner. */}
            <View className="absolute -bottom-1 end-0 rounded-[20px]" style={{ boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: -4, color: colors.shadow }] }}>
              <ProductThumb imagePath={null} photoUri={draft.productPhoto?.uri ?? simulation?.product.imageUrl ?? null} size={64} radius={20} />
            </View>
          </View>

          <View className="mt-9 gap-3 self-stretch px-4" style={{ opacity: simulation ? 1 : 0 }}>
            {/* Hidden until the first status arrives, so it never shows a step that isn't true. */}
            {steps.map(({ key, state }) => (
              <View key={key} className="flex-row items-center gap-3" accessible accessibilityLabel={`${t(`preparing.steps.${key}`)}, ${t(`preparing.state.${state}`)}`}>
                <View className="h-6 w-6 items-center justify-center">
                  {state === "done" ? (
                    <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={21} tintColor={colors.mark} />
                  ) : state === "active" ? (
                    <PulseDots size={5} />
                  ) : state === "failed" ? (
                    <SymbolView name={{ ios: "exclamationmark.circle", android: "error_outline" }} size={21} tintColor={colors.warning} />
                  ) : (
                    <View className="h-[17px] w-[17px] rounded-full border-[1.5px] border-foreground/25" />
                  )}
                </View>
                <Text
                  maxFontSizeMultiplier={1.3}
                  className={`flex-1 text-left font-sans text-[16px] ${state === "waiting" ? "text-foreground-muted" : "text-heading"}`}
                >
                  {t(`preparing.steps.${key}`)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View className="gap-3" style={{ paddingHorizontal: STEP_PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
          {failed ? (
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
          ) : (
            // Status, not a promise of time: it reads what the server reported last.
            <GlassSurface radius={999} className="h-[50px] items-center justify-center px-6">
              <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} className="font-display-medium text-[18px] text-heading">
                {running && ready === total - 1 && total > 0
                  ? t("preparing.almostReady")
                  : running && ready > 0
                    ? t("preparing.daysReady", { ready, total })
                    : t("preparing.working")}
              </Text>
            </GlassSurface>
          )}
          {/* Neem Plus can go home while it runs (it lands in History); the free simulation goes one
              way. The bell asks for a push when it's ready. */}
          {(flow === "plus" || (simulation && running)) && (
            <View className="flex-row items-center gap-3">
              {flow === "plus" ? (
                <View className="flex-1">
                  <SecondaryButton label={t("preparing.goHome")} icon={{ ios: "house", android: "home" }} onPress={goHome} />
                </View>
              ) : (
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                  {t(notifyOn ? "preparing.notifyOnHint" : "preparing.leaveHint")}
                </Text>
              )}
              {simulation && running && (
                <NotifyReady simulationId={simulation.id} initiallyOn={simulation.notifyWhenReady} onChange={setNotifyOn} />
              )}
            </View>
          )}
          {flow === "plus" && (
            <Text maxFontSizeMultiplier={1.3} className="text-center font-sans text-[12px] leading-[17px] text-foreground-muted">
              {t(notifyOn && running ? "preparing.notifyOnHint" : "preparing.leaveHint")}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
