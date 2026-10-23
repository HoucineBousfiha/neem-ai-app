import { Image } from "@/components/app-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import { Easing, useAnimatedReaction, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { SegmentedControl } from "@/components/segmented-control";
import { AboutSheet } from "@/components/simulation/about-sheet";
import { DaySlider } from "@/components/simulation/day-slider";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useIsFree } from "@/lib/purchases";
import { remoteImages } from "@/lib/remote-images";
import { useSimulation, useUnlockWithPlus } from "@/lib/simulation-client";
import { frameSources, lockedFrames, simulationGeometry } from "@/lib/simulation-frames";
import { DAYS, LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

import { type CompareMode, PairCompare } from "./pair-compare";

// Below this height the subtitle gives its room to the faces, so the screen never has to scroll.
const ROOMY_HEIGHT = 760;

/**
 * Compare side by side (Neem Plus): two simulations, A (the one it was opened from) and B (picked
 * next), usually of the same face; on two different faces it opens Side by side, not Overlay. The faces fill the room left between the title and the timeline, so the
 * screen never scrolls; Overlay puts them on either side of a divider, Side by side next to each
 * other, and the day slider moves both through the 90 days together.
 */
export function CompareScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { a: aId, b: bId } = useLocalSearchParams<{ a: string; b: string }>();
  const a = useSimulation(aId);
  const b = useSimulation(bId);
  // Plus users see every day: a free simulation's Day 30 and 60 are made now if they're still locked.
  useUnlockWithPlus(a.simulation, a.replace);
  useUnlockWithPlus(b.simulation, b.replace);

  // Neem Plus only: reached without it (a link, Plus just ended), the plans open instead.
  const free = useIsFree();
  useEffect(() => {
    if (free) router.replace("/paywall");
  }, [free]);

  // The user's choice of view; until then Overlay, or Side by side for two different faces.
  const [chosenMode, setMode] = useState<CompareMode | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const progress = useSharedValue(0);
  const [index, setIndex] = useState(0);
  useAnimatedReaction(
    () => Math.round(progress.get()),
    (nearest, previous) => {
      if (nearest !== previous) scheduleOnRN(setIndex, nearest);
    },
  );

  // Arrival: both journeys play once, Day 0 → Day 90, like the simulation screen.
  const loaded = a.simulation !== null && b.simulation !== null;
  // Two different faces: half of one face against half of another reads oddly, so start Side by side.
  const otherFace = loaded && a.simulation?.faceModel.id !== b.simulation?.faceModel.id;
  const mode = chosenMode ?? (otherFace ? "sideBySide" : "overlay");
  useEffect(() => {
    if (!loaded) return;
    progress.set(reduceMotion ? LAST_FRAME : withDelay(600, withTiming(LAST_FRAME, { duration: 2400, easing: Easing.inOut(Easing.cubic) })));
  }, [progress, reduceMotion, loaded]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/history"));
  const again = () => router.replace({ pathname: "/simulate/compare-with", params: { simulationId: aId } });

  const imageWidth = Math.round(viewport.width * 1.3);
  const sideA = a.simulation && { frames: frameSources(a.simulation, "full", imageWidth), locked: lockedFrames(a.simulation), product: a.simulation.product };
  const sideB = b.simulation && { frames: frameSources(b.simulation, "full", imageWidth), locked: lockedFrames(b.simulation), product: b.simulation.product };
  const locked = sideA && sideB ? DAYS.map((_, i) => sideA.locked[i] || sideB.locked[i]) : undefined;
  const error = a.error ?? b.error;

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-4" style={{ paddingTop: insets.top + 6, paddingBottom: insets.bottom + 8 }}>
        <View className="h-11 flex-row items-center justify-between px-0.5">
          <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("freeSimulation.back")} onPress={back} directional />
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="mx-3 shrink font-sans-medium text-[15px] text-heading">
            {t("compare.title")}
          </Text>
          <GlassIconButton icon={{ ios: "info", android: "info" }} label={t("compare.about")} onPress={() => setAboutOpen(true)} />
        </View>

        <Text maxFontSizeMultiplier={1.15} className="mt-4 px-1 text-left font-display text-[32px] leading-[38px] text-heading">
          {t("compare.heading")}
        </Text>
        {viewport.height >= ROOMY_HEIGHT && (
          <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="mt-1.5 px-1 text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
            {t("compare.subtitle")}
          </Text>
        )}

        <View className="mt-4">
          <SegmentedControl
            size="compact"
            options={[
              { value: "sideBySide", label: t("compare.modeSideBySide") },
              { value: "overlay", label: t("compare.modeOverlay") },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>

        <View className="mt-4 flex-1">
          {sideA && sideB && a.simulation ? (
            <PairCompare a={sideA} b={sideB} geometry={simulationGeometry(a.simulation)} mode={mode} progress={progress} day={DAYS[index]} />
          ) : error ? (
            <View className="flex-1 justify-center">
              <ErrorState
                onRetry={() => {
                  void a.reload();
                  void b.reload();
                }}
              />
            </View>
          ) : (
            // The two faces on their way: the card's own shape.
            <SkeletonGroup label={t("simulationFlow.loading")} style={{ flex: 1 }}>
              <Skeleton height="100%" radius={28} />
            </SkeletonGroup>
          )}
        </View>

        <View className="mt-3">
          <DaySlider progress={progress} index={index} locked={locked} />
        </View>
        <View className="mt-3">
          <PrimaryButton label={t("compare.again")} icon={{ ios: "arrow.triangle.2.circlepath", android: "sync" }} onPress={again} />
        </View>
      </View>

      {aboutOpen && <AboutSheet title={t("compare.about")} body={t(otherFace ? "compare.aboutBodyOtherFace" : "compare.aboutBody")} onClose={() => setAboutOpen(false)} />}
    </View>
  );
}
