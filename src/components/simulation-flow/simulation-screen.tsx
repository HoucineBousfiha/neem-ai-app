import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { CompareViewer, type FaceGeometry, type FaceLayout } from "@/components/simulation/compare-viewer";
import { DaySlider, SNAP_SPRING } from "@/components/simulation/day-slider";
import { AboutSheet } from "@/components/simulation/about-sheet";
import { openAiReport } from "@/lib/ai-report";
import { usePlus } from "@/lib/purchases";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useApi } from "@/lib/api";
import { isActive, retrySimulation, useImageWidths, useSimulation, useUnlockWithPlus } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import { frameSources, lockedFrames, simulationGeometry } from "@/lib/simulation-frames";
import { DAYS, LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

import { alertFlowError } from "./flow-errors";

const HEADER_HEIGHT = 44;
const SIDE_PADDING = 16;
// The face is drawn wider than the screen so it fills it like the design (ears near the edges).
const FACE_SCALE = 1.36;
// Slider card + call to action, until measured.
const PANEL_ESTIMATE = 156;

/**
 * Simulation result: the face over a 90-day timeline. A glass card scrubs Day 0 → 90 (the face
 * crossfades between the generated frames and snaps to each day), and a divider compares the
 * selected day with Day 0, the untouched photo of the chosen face. Days still being generated show
 * a loading note; the rest of the timeline stays usable. The free simulation's Day 30 and 60 are
 * part of Neem Plus: they show blurred with the way to subscribe, and are generated as soon as the
 * user has Plus (a status under the header says so while they're made).
 */
export function SimulationScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { simulationId, from } = useLocalSearchParams<{ simulationId: string; from?: string }>();
  const { simulation, error, replace, reload } = useSimulation(simulationId);
  // Back from the paywall with Neem Plus: the locked days are generated now.
  useUnlockWithPlus(simulation, replace);

  const progress = useSharedValue(0);
  const [index, setIndex] = useState(0);
  const [panelHeight, setPanelHeight] = useState(PANEL_ESTIMATE);

  // Opened from a link or after a reload there is no history: go to the previous step instead.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(flow === "free" ? "/free-simulation" : "/history"));

  // Labels and buttons follow the day nearest the thumb, including mid-drag.
  useAnimatedReaction(
    () => Math.round(progress.get()),
    (nearest, previous) => {
      if (nearest !== previous) scheduleOnRN(setIndex, nearest);
    },
  );

  // Arrival: play the journey once, Day 0 → Day 90, so the change reads before anyone touches it.
  const loaded = simulation !== null;
  useEffect(() => {
    if (!loaded) return;
    progress.set(
      reduceMotion ? LAST_FRAME : withDelay(700, withTiming(LAST_FRAME, { duration: 2400, easing: Easing.inOut(Easing.cubic) })),
    );
  }, [progress, reduceMotion, loaded]);

  const step = (delta: number) => {
    const next = Math.min(LAST_FRAME, Math.max(0, index + delta));
    progress.set(withSpring(next, SNAP_SPRING));
  };

  // "About this simulation": a bottom sheet from the info button.
  const [aboutOpen, setAboutOpen] = useState(false);

  const geometry = simulation ? simulationGeometry(simulation) : null;
  const layout = geometry
    ? faceLayout(geometry, {
        width: viewport.width,
        height: viewport.height,
        headerBottom: insets.top + 6 + HEADER_HEIGHT,
        panelTop: viewport.height - insets.bottom - 8 - panelHeight,
      })
    : null;
  const arrowsTop = layout && geometry ? layout.imageTop + layout.imageWidth * geometry.aspect * 0.5 - 20 : viewport.height / 2;
  const day = DAYS[index];
  const locked = simulation ? lockedFrames(simulation) : undefined;
  const dayLocked = !!locked?.[index];
  // A day the last run couldn't make: say so, and offer to make the missing days again.
  const dayFailed = simulation?.status === "failed" && simulation.frames[index]?.status === "failed";
  const api = useApi();
  const widths = useImageWidths();
  const retrying = useRef(false);
  const retry = () => {
    if (!simulation || retrying.current) return;
    retrying.current = true;
    // No wait on the button: the request goes out and the screen shows the days being made.
    retrySimulation(api, simulation.id, widths)
      .then(replace, (err) => alertFlowError(t, err, "retry-simulation"))
      .finally(() => {
        retrying.current = false;
      });
  };
  const unlock = () => router.push("/paywall");
  // Compare side by side (Neem Plus): pick another simulation of this face; Neem Free sees the plans.
  const plus = usePlus();
  const compare = () =>
    simulation && router.push(plus ? { pathname: "/simulate/compare-with", params: { simulationId: simulation.id } } : "/paywall");

  return (
    <View style={{ flex: 1, backgroundColor: geometry?.background ?? colors.studioDeep }}>
      {simulation && layout && geometry ? (
        <CompareViewer
          layout={layout}
          progress={progress}
          day={day}
          geometry={geometry}
          frames={frameSources(simulation, "full", layout.imageWidth)}
          locked={locked}
          generating={isActive(simulation.status)}
        />
      ) : (
        <View className="flex-1 items-center justify-center gap-3 px-10">
          {error ? (
            <View className="self-stretch">
              <ErrorState
                reason={error === "not_found" ? "notFound" : "auto"}
                body={error === "not_found" ? t("simulationFlow.errors.notFound") : undefined}
                onRetry={() => void reload()}
              />
            </View>
          ) : (
            // The face on its way: a portrait-shaped block where it will appear.
            <SkeletonGroup label={t("simulationFlow.loading")}>
              <Skeleton width={viewport.width * 0.62} height={viewport.width * 0.62 * 1.3} radius={viewport.width * 0.31} />
            </SkeletonGroup>
          )}
        </View>
      )}

      <View
        pointerEvents="box-none"
        className="flex-row items-center justify-between"
        style={{ position: "absolute", left: 0, right: 0, top: insets.top + 6, height: HEADER_HEIGHT, paddingHorizontal: SIDE_PADDING + 2 }}
      >
        {flow === "plus" ? (
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("freeSimulation.back")}
            onPress={goBack}
            directional
          />
        ) : (
          // The free simulation goes one way; the space keeps the badge centered.
          <View style={{ width: 40 }} />
        )}
        <GlassSurface radius={999} className="h-[40px] flex-row items-center gap-2 px-4">
          <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={16} weight="semibold" tintColor={colors.mark} />
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-sans-medium text-[15px] text-heading">
            {t("simulation.badge")}
          </Text>
        </GlassSurface>
        <GlassIconButton icon={{ ios: "info", android: "info" }} label={t("simulation.about")} onPress={() => setAboutOpen(true)} />
      </View>

      {/* Under the info button: compare this simulation with another one (not in the one-way free flow). */}
      {flow === "plus" && simulation && !isActive(simulation.status) && (
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(220)}
          className="absolute"
          style={{ top: insets.top + 6 + HEADER_HEIGHT + 10, end: SIDE_PADDING + 2 }}
        >
          <GlassIconButton icon={{ ios: "square.split.2x1", android: "compare" }} label={t("compare.open")} onPress={compare} />
        </Animated.View>
      )}

      {simulation && (
        <View
          pointerEvents="box-none"
          className="flex-row justify-between"
          style={{ position: "absolute", left: 0, right: 0, top: arrowsTop, paddingHorizontal: SIDE_PADDING }}
        >
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "chevron_left" }}
            label={t("simulation.previousDay")}
            onPress={() => step(-1)}
            disabled={index === 0}
            directional
          />
          <GlassIconButton
            icon={{ ios: "chevron.right", android: "chevron_right" }}
            label={t("simulation.nextDay")}
            onPress={() => step(1)}
            disabled={index === LAST_FRAME}
            directional
          />
        </View>
      )}

      {simulation && isActive(simulation.status) && (
        // Days being made (the full timeline after subscribing, or a retry): say so under the header.
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(220)}
          exiting={reduceMotion ? undefined : FadeOut.duration(220)}
          pointerEvents="none"
          className="absolute items-center"
          style={{ left: 0, right: 0, top: insets.top + 6 + HEADER_HEIGHT + 10 }}
        >
          <GlassSurface radius={999} className="h-9 flex-row items-center gap-2 px-4">
            <PulseDots />
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="font-sans-medium text-[13px] text-heading">
              {t("simulation.creatingTimeline")}
            </Text>
          </GlassSurface>
        </Animated.View>
      )}

      {dayFailed && (
        <Animated.View
          key={`failed-${day}`}
          entering={reduceMotion ? undefined : FadeIn.duration(220)}
          exiting={reduceMotion ? undefined : FadeOut.duration(140)}
          pointerEvents="box-none"
          className="absolute items-center"
          style={{ left: 0, right: 0, top: arrowsTop - 46 }}
        >
          <GlassSurface radius={24} className="items-center px-5 py-4" style={{ maxWidth: viewport.width - 144 }}>
            <SymbolView name={{ ios: "exclamationmark.circle", android: "error_outline" }} size={20} tintColor={colors.warning} />
            <Text maxFontSizeMultiplier={1.2} className="mt-2 text-center font-sans-medium text-[14px] leading-[20px] text-heading">
              {t("simulation.dayFailed", { day })}
            </Text>
            {simulation?.canRetry && (
              <Pressable accessibilityRole="button" onPress={retry} hitSlop={8} className="mt-2">
                {({ pressed }) => (
                  <Text
                    maxFontSizeMultiplier={1.2}
                    className="font-sans-semibold text-[14px] text-heading underline"
                    style={{ opacity: pressed ? 0.6 : 1 }}
                  >
                    {t("simulationFlow.tryAgain")}
                  </Text>
                )}
              </Pressable>
            )}
          </GlassSurface>
        </Animated.View>
      )}

      {dayLocked && (
        // Over the blurred face, between the day arrows: what this day is and the way to it.
        <Animated.View
          key={day}
          entering={reduceMotion ? undefined : FadeIn.duration(220)}
          exiting={reduceMotion ? undefined : FadeOut.duration(140)}
          pointerEvents="box-none"
          className="absolute items-center"
          style={{ left: 0, right: 0, top: arrowsTop - 46 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t("simulation.lockedTitle", { day })}. ${t("simulation.lockedBody")}`}
            accessibilityHint={t("timelineSummary.lockedHint")}
            onPress={unlock}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1, maxWidth: viewport.width - 144 })}
          >
            <GlassSurface radius={24} className="items-center px-5 py-4">
              <SymbolView name={{ ios: "lock.fill", android: "lock" }} size={20} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.2} className="mt-2 text-center font-display text-[18px] leading-[24px] text-heading">
                {t("simulation.lockedTitle", { day })}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="mt-1 text-center font-sans text-[13px] leading-[18px] text-foreground-muted">
                {t("simulation.lockedBody")}
              </Text>
            </GlassSurface>
          </Pressable>
        </Animated.View>
      )}

      <View
        pointerEvents="box-none"
        style={{ position: "absolute", left: SIDE_PADDING, right: SIDE_PADDING, bottom: insets.bottom + 8 }}
        onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}
      >
        <DaySlider progress={progress} index={index} locked={locked} />

        <View className="mt-3.5">
          {dayLocked ? (
            <PrimaryButton label={t("simulation.unlock")} icon={{ ios: "lock.open", android: "lock_open" }} onPress={unlock} />
          ) : (
            <PrimaryButton
              label={t("simulation.seeSummary")}
              disabled={!simulation}
              onPress={() => simulation && router.push({
                  pathname: flowPath(flow, "summary"),
                  // Reopened from History: the summary stays view-only.
                  params: from === "history" ? { simulationId: simulation.id, from } : { simulationId: simulation.id },
                })}
            />
          )}
        </View>
      </View>

      {aboutOpen && (
        <AboutSheet
          product={simulation?.product}
          onClose={() => setAboutOpen(false)}
          // A problem with this very simulation: the report carries its id and the day on screen.
          onReport={
            simulation
              ? () => {
                  setAboutOpen(false);
                  openAiReport({ about: "simulation", id: simulation.id, day, label: simulation.product.name ?? simulation.product.brand });
                }
              : undefined
          }
        />
      )}
    </View>
  );
}

/**
 * Sizes and places the face so the head (hair to chin) sits centered between the header and
 * the timeline panel, as large as fits; the neck runs on behind the panel.
 */
function faceLayout(
  geometry: FaceGeometry,
  { width, height, headerBottom, panelTop }: { width: number; height: number; headerBottom: number; panelTop: number },
): FaceLayout {
  const top = headerBottom + 16;
  const bottom = panelTop - 20;
  const span = geometry.chin - geometry.top;
  const imageHeight = Math.min(width * FACE_SCALE * geometry.aspect, (bottom - top) / span);
  const center = (top + bottom) / 2;
  return {
    width,
    height,
    imageWidth: imageHeight / geometry.aspect,
    imageTop: center - ((geometry.top + geometry.chin) / 2) * imageHeight,
    lineTop: headerBottom + 4,
    lineBottom: panelTop - 14,
  };
}
