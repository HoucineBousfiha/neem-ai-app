import { type ImageSource } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FacePreview, PreviewEyeButton } from "@/components/free-simulation/face-preview";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { FaceThumb } from "@/components/simulation/face-thumb";
import { Skeleton, SkeletonGroup, SkeletonText } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { openAiReport } from "@/lib/ai-report";
import { productHref } from "@/lib/marketplace/catalog";
import { usePlus } from "@/lib/purchases";
import { isActive, useSimulation, useUnlockWithPlus } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import { frameSources, lockedFrames, simulationGeometry, summaryFor } from "@/lib/simulation-frames";
import { DAY_SUMMARY, DAYS, lockedTeaser } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

import { AvailableInShops } from "./available-in-shops";
import { ReportLink, SecondaryButton } from "./parts";

// Thumbnails are this size when the screen has room, and shrink (down to MIN_THUMB) on short
// screens so the whole summary fits without scrolling.
const MAX_THUMB = 84;
const MIN_THUMB = 60;
const MIN_ROW_GAP = 10;
const DOT = 13;
const RAIL_COLUMN = 18;

/** Where routine setup lives for each flow; it receives the simulation to link the routine to. */
const routineSetup = (flow: Flow, simulationId: string) =>
  flow === "free"
    ? ({ pathname: "/free-simulation/routine-setup", params: { simulationId } } as const)
    : ({ pathname: "/routine-setup", params: { simulationId } } as const);

/**
 * Simulation result, step 2: the four days at a glance (no slider), each with its face and the
 * simulation's own note for that day, then "Set up my routine" (always: the routine step ends every
 * simulation's flow, and edits the product's routine when it is on the schedule already). Once
 * that step is behind the user, the simulation is view-only: back (to its timeline) or "Back to
 * history", to the other simulations. There is nothing to save: every
 * simulation is kept in History as soon as its result exists (the server does it). Fits one screen: the timeline takes the space between the header and
 * the note, rows spread evenly. Days locked behind Neem Plus (the free simulation's Day 30 and
 * 60) show blurred and lead to the paywall.
 */
export function TimelineSummaryScreen({ flow }: { flow: Flow }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const { simulation, replace } = useSimulation(simulationId);
  // The flow is finished (routine saved or skipped): only looked at, no routine step again.
  const finished = flow === "plus" && !!simulation?.routineStepDone;
  useUnlockWithPlus(simulation, replace);
  const generating = !!simulation && isActive(simulation.status);
  const [timelineHeight, setTimelineHeight] = useState(0);
  // The day opened full screen with the eye.
  const [preview, setPreview] = useState<{ source: ImageSource; label: string } | null>(null);
  const plus = usePlus();
  const viewport = useWindowDimensions();

  // Opened from a link or after a reload there is no history: go to the previous step instead.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: flowPath(flow, "simulation"), params: { simulationId } });

  const thumb = Math.max(MIN_THUMB, Math.min(MAX_THUMB, (timelineHeight - MIN_ROW_GAP * (DAYS.length - 1)) / DAYS.length));

  // Rows settle in one after another, top to bottom, like the days they stand for.
  const rowEntering = (i: number) => motion.stagger(i, 160, 110);

  const sources = simulation ? frameSources(simulation, "thumb", MAX_THUMB / 0.72) : [];
  const geometry = simulation ? simulationGeometry(simulation) : null;
  const locked = simulation ? lockedFrames(simulation) : [];
  // Full size for the preview: the viewer's URLs, so the images usually come from the cache.
  const fullSources = simulation ? frameSources(simulation, "full", viewport.width) : [];

  return (
    <View className="flex-1 bg-canvas" style={{ paddingTop: insets.top + 4, paddingBottom: insets.bottom + 12 }}>
      <LeafBackdrop />

      <StepHeader title={t("timelineSummary.title")} subtitle={t("timelineSummary.subtitle")} onBack={flow === "plus" ? goBack : undefined} />

      <View className="mt-6 flex-1" style={{ paddingHorizontal: STEP_PADDING_X }}>
        <View className="flex-1 justify-between" onLayout={(e) => setTimelineHeight(e.nativeEvent.layout.height)}>
          {!simulation && timelineHeight > 0 && (
            // The four days on their way: the rail, dots, labels, faces and notes in their places.
            <SkeletonGroup label={t("simulationFlow.loading")} className="flex-1 justify-between">
              {DAYS.map((day) => (
                <View key={day} className="flex-row items-center" style={{ height: thumb }}>
                  <View className="items-center" style={{ width: RAIL_COLUMN }}>
                    <View className="rounded-full border-2 bg-canvas" style={{ width: DOT, height: DOT, borderColor: colors.mark }} />
                  </View>
                  <View className="ms-2.5 w-[74px]">
                    <Skeleton width={52} height={15} radius={8} />
                  </View>
                  <Skeleton width={thumb} height={thumb} radius={18} />
                  <View className="ms-3.5 flex-1">
                    <SkeletonText lines={3} lineHeight={11} gap={7} />
                  </View>
                </View>
              ))}
            </SkeletonGroup>
          )}
          {timelineHeight > 0 && simulation && geometry && (
            <>
              {/* Rail through the day dots, from the first to the last. */}
              <View
                className="absolute w-[2px] rounded-full"
                style={{
                  start: RAIL_COLUMN / 2 - 1,
                  top: thumb / 2,
                  bottom: thumb / 2,
                  backgroundColor: colors.mark,
                }}
              />
              {DAYS.map((day, i) => (
                <Animated.View key={day} entering={rowEntering(i)} style={{ height: thumb }}>
                  <Pressable
                    disabled={!locked[i]}
                    accessibilityRole={locked[i] ? "button" : undefined}
                    accessibilityLabel={locked[i] ? `${t("simulation.lockedDay", { day })}. ${t("timelineSummary.lockedDay")}` : undefined}
                    accessibilityHint={locked[i] ? t("timelineSummary.lockedHint") : undefined}
                    onPress={() => router.push("/paywall")}
                    className="flex-1 flex-row items-center"
                    style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                  >
                    <View className="items-center" style={{ width: RAIL_COLUMN }}>
                      <View className="rounded-full border-2 bg-canvas" style={{ width: DOT, height: DOT, borderColor: colors.mark }} />
                    </View>
                    <Text
                      maxFontSizeMultiplier={1.2}
                      numberOfLines={1}
                      className="ms-2.5 w-[74px] text-left font-sans-semibold text-[17px] text-heading"
                    >
                      {t("simulation.day", { day })}
                    </Text>
                    <View>
                      <FaceThumb
                        source={locked[i] ? lockedTeaser(sources) : (sources[i] ?? null)}
                        geometry={geometry}
                        size={thumb}
                        label={t(locked[i] ? "simulation.lockedDay" : "timelineSummary.faceLabel", { day })}
                        locked={locked[i]}
                      />
                      {generating && !locked[i] && !sources[i] && (
                        // A day still being made (the full timeline after subscribing).
                        <View pointerEvents="none" className="absolute inset-0">
                          <Skeleton height="100%" radius={18} />
                        </View>
                      )}
                      {!locked[i] && fullSources[i] && (
                        <View className="absolute bottom-1 end-1">
                          <PreviewEyeButton
                            size={26}
                            label={t("timelineSummary.viewDay", { day })}
                            onPress={() => setPreview({ source: fullSources[i]!, label: t("timelineSummary.faceLabel", { day }) })}
                          />
                        </View>
                      )}
                    </View>
                    {locked[i] ? (
                      <Text
                        maxFontSizeMultiplier={1.2}
                        numberOfLines={3}
                        className="ms-3.5 flex-1 text-left font-sans-medium text-[14px] leading-[20px] text-heading"
                      >
                        {t("timelineSummary.lockedDay")}
                      </Text>
                    ) : (
                      <Text
                        maxFontSizeMultiplier={1.2}
                        numberOfLines={4}
                        className="ms-3.5 flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted"
                      >
                        {summaryFor(simulation, day, i18n.language) ?? t(DAY_SUMMARY[day])}
                      </Text>
                    )}
                  </Pressable>
                </Animated.View>
              ))}
            </>
          )}
        </View>

        <Animated.View entering={rowEntering(DAYS.length)} className="mt-6">
          <GlassSurface radius={22} className="flex-row items-center gap-3.5 px-5 py-4">
            {/* Sage wash: the note reads as guidance, not as another day. */}
            <View pointerEvents="none" className="absolute inset-0 rounded-[22px] bg-accent/25 dark:bg-highlight/50" />
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={24} tintColor={colors.mark} />
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[14px] leading-[20px] text-foreground">
                {t(simulation?.conservative ? "timelineSummary.noteConservative" : "timelineSummary.note")}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
                {t("simulation.disclaimer")}
              </Text>
            </View>
          </GlassSurface>
          {/* Detailed insights (Neem Plus): each concern, day by day. Neem Free sees the lock and the plans. */}
          {simulation?.planned && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("insights.open")}
              accessibilityHint={plus ? t("insights.openHint") : t("timelineSummary.lockedHint")}
              onPress={() => router.push(plus ? { pathname: "/simulate/insights", params: { simulationId: simulation.id } } : "/paywall")}
              className={`mt-2 h-11 flex-row items-center gap-2.5 rounded-full px-4 ${GLASS_LITE}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <SymbolView name={{ ios: "chart.bar.doc.horizontal", android: "insights" }} size={18} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="flex-1 text-left font-sans-medium text-[14px] text-heading">
                {t("insights.open")}
              </Text>
              {!plus && <SymbolView name={{ ios: "lock.fill", android: "lock" }} size={14} tintColor={colors.foregroundMuted} />}
              <SymbolView
                name={{ ios: "chevron.right", android: "chevron_right" }}
                size={13}
                tintColor={colors.foregroundMuted}
                style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
              />
            </Pressable>
          )}
          {/* A scanned product sold in the marketplace: its offers. */}
          {simulation && !simulation.listing && <AvailableInShops scanId={simulation.product.scanId} className="mt-2" />}
          {/* Simulated from a marketplace product: back to it, to see its offers and buy it. */}
          {simulation?.listing && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("timelineSummary.seeOffers")}
              onPress={() => simulation.listing && router.push(productHref(simulation.listing.slug))}
              className={`mt-2 h-11 flex-row items-center gap-2.5 rounded-full px-4 ${GLASS_LITE}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <SymbolView name={{ ios: "bag", android: "shopping_bag" }} size={18} tintColor={colors.mark} />
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="flex-1 text-left font-sans-medium text-[14px] text-heading">
                {t("timelineSummary.seeOffers")}
              </Text>
              <SymbolView
                name={{ ios: "chevron.right", android: "chevron_right" }}
                size={13}
                tintColor={colors.foregroundMuted}
                style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
              />
            </Pressable>
          )}
        </Animated.View>
        {/* The day lines are written by AI: they can be reported from here. */}
        {simulation && (
          <ReportLink
            label={t("timelineSummary.reportProblem")}
            onPress={() => openAiReport({ about: "summary", id: simulation.id, label: simulation.product.name ?? simulation.product.brand })}
          />
        )}

        <View className="mt-4">
          {finished ? (
            <SecondaryButton label={t("timelineSummary.backToHistory")} onPress={() => router.dismissTo("/history")} />
          ) : flow === "plus" && !simulation ? (
            // Loading (a moment): the right button appears, never the wrong one first.
            <View style={{ height: 50 }} />
          ) : (
            // The routine links to this simulation, so it waits for the result (Day 90) to exist.
            <PrimaryButton
              label={t("timelineSummary.setUpRoutine")}
              onPress={() => simulation && router.push(routineSetup(flow, simulation.id))}
              disabled={!simulation?.canSave}
            />
          )}
        </View>
      </View>

      <FacePreview source={preview?.source ?? null} label={preview?.label ?? ""} onClose={() => setPreview(null)} />
    </View>
  );
}
