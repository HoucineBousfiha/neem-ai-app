import { type ImageSource } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FacePreview, PreviewEyeButton } from "@/components/free-simulation/face-preview";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GlassSurface } from "@/components/glass/glass-surface";
import { FaceThumb } from "@/components/simulation/face-thumb";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { isActive, saveSimulation, useSimulation, useUnlockWithPlus } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import { frameSources, lockedFrames, simulationGeometry, summaryFor } from "@/lib/simulation-frames";
import { DAY_SUMMARY, DAYS, lockedTeaser } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

import { alertFlowError } from "./flow-errors";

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
 * simulation's own note for that day, then "Save to my history". Saving confirms in a sheet that
 * leads to routine setup. Fits one screen: the timeline takes the space between the header and
 * the note, rows spread evenly. Days locked behind Neem Plus (the free simulation's Day 30 and
 * 60) show blurred and lead to the paywall.
 */
export function TimelineSummaryScreen({ flow }: { flow: Flow }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const api = useApi();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const { simulation, replace } = useSimulation(simulationId);
  useUnlockWithPlus(simulation, replace);
  const generating = !!simulation && isActive(simulation.status);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [timelineHeight, setTimelineHeight] = useState(0);
  // The day opened full screen with the eye.
  const [preview, setPreview] = useState<{ source: ImageSource; label: string } | null>(null);
  const viewport = useWindowDimensions();

  // Opened from a link or after a reload there is no history: go to the previous step instead.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: flowPath(flow, "simulation"), params: { simulationId } });

  const thumb = Math.max(MIN_THUMB, Math.min(MAX_THUMB, (timelineHeight - MIN_ROW_GAP * (DAYS.length - 1)) / DAYS.length));

  // Rows settle in one after another, top to bottom, like the days they stand for.
  const rowEntering = (i: number) => (reduceMotion ? undefined : FadeInDown.delay(120 + i * 90).duration(420));

  const save = async () => {
    if (!simulation) return;
    setSaving(true);
    try {
      await saveSimulation(api, simulation.id);
      setSaved(true);
    } catch (err) {
      alertFlowError(t, err, "save-simulation");
    } finally {
      setSaving(false);
    }
  };

  const alreadySaved = !!simulation?.savedAt && !saved;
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
          {!simulation && (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator color={colors.mark} />
            </View>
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
                        <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                          <ActivityIndicator size="small" color={colors.mark} />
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
        </Animated.View>

        <View className="mt-4">
          {alreadySaved ? (
            <PrimaryButton
              label={t("timelineSummary.setUpRoutine")}
              onPress={() => simulation && router.push(routineSetup(flow, simulation.id))}
            />
          ) : (
            <PrimaryButton
              label={t("timelineSummary.save")}
              icon={{ ios: "bookmark", android: "bookmark_border" }}
              onPress={() => void save()}
              loading={saving}
              disabled={!simulation?.canSave}
            />
          )}
        </View>
      </View>

      <FacePreview source={preview?.source ?? null} label={preview?.label ?? ""} onClose={() => setPreview(null)} />

      {saved && simulation && <SavedSheet onNext={() => router.push(routineSetup(flow, simulation.id))} />}
    </View>
  );
}

/** Confirmation after saving: a check, where the simulation now lives, and the way on to routine setup. */
function SavedSheet({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  return (
    <View style={{ position: "absolute", inset: 0 }} accessibilityViewIsModal>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(150)}
        style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
      />
      <Animated.View
        // A quick, plain fade: the save is instant, so the confirmation should feel instant too.
        entering={reduceMotion ? undefined : FadeIn.duration(150)}
        style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 12 }}
      >
        <GlassSurface radius={30} className="items-center px-7 pb-6 pt-8">
          <View
            className="h-[68px] w-[68px] items-center justify-center rounded-full"
            style={{
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
              boxShadow: [{ offsetX: 0, offsetY: 10, blurRadius: 22, spreadDistance: -6, color: colors.shadow }],
            }}
          >
            <SymbolView name={{ ios: "checkmark", android: "check" }} size={30} weight="semibold" tintColor={colors.onBrand} />
          </View>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-5 text-center font-display text-[26px] leading-[32px] text-heading"
          >
            {t("timelineSummary.savedTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[16px] leading-[23px] text-foreground-muted">
            {t("timelineSummary.savedBody")}
          </Text>
          <View className="mt-7 self-stretch">
            {/* Routine setup records the save on the way out, whether the user confirms or skips. */}
            <PrimaryButton label={t("timelineSummary.setUpRoutine")} onPress={onNext} />
          </View>
        </GlassSurface>
      </Animated.View>
    </View>
  );
}
