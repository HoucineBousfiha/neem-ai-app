import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { router, useFocusEffect, useScrollToTop } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import type { FaceGeometry } from "@/components/simulation/compare-viewer";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useApi } from "@/lib/api";
import { usePlus } from "@/lib/purchases";
import { remoteImages } from "@/lib/remote-images";
import { sameData } from "@/lib/same-data";
import { listSimulations, type SimulationDto, useImageWidths, useSimulation } from "@/lib/simulation-client";
import { flowPath } from "@/lib/simulation-flow";
import { frameSources, simulationGeometry } from "@/lib/simulation-frames";
import { LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";
import { useMotion, usePressScale } from "@/theme/motion";

const THUMB = 84;
const PRODUCT = 28;
// The face spans this fraction of the thumbnail's width (as in FaceThumb).
const HEAD_WIDTH = 0.72;
// The newest simulation wears a "New" badge for this long after it was saved.
const NEW_FOR_MS = 48 * 60 * 60 * 1000;

/** Label text read off the pack often comes all in capitals: shown in title case ("Bright Anti-Acne Serum"). */
const readable = (text: string | null) =>
  text && /[A-Z]/.test(text) && text === text.toUpperCase()
    ? text.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
    : text;

/** What the card is about: the product's name (its brand when the name wasn't read). */
const cardTitle = (t: TFunction, product: SimulationDto["product"]) => readable(product.name ?? product.brand) ?? t("history.cardTitle");

/** The product row names the brand (the product itself is in the title); just its photo when none was read. */
const brandOf = (product: SimulationDto["product"]) => readable(product.brand);

/**
 * History tab: saved simulations, newest first, under the one still being made (if any). Each card
 * reopens its timeline and downloads its own report (the Skincare Report's template, for that one
 * simulation); the button at the top end makes the full Skincare Report. Both are Neem Plus: Neem
 * Free sees the plans.
 */
export default function History() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const api = useApi();
  const widths = useImageWidths();
  const tabBarSpace = useTabBarSpace();
  const plus = usePlus();
  // Tapping History in the tab bar while already on History glides back to the top.
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  // `loadedAt`: when the list was read (each time the tab opens), for the "New" badge.
  const [state, setState] = useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; simulations: SimulationDto[]; loadedAt: number }
  >({
    status: "loading",
  });
  // The simulation still being made (Neem Plus can leave it running): followed here until it's saved.
  const [runningId, setRunningId] = useState<string | null>(null);
  const running = useSimulation(runningId ?? undefined).simulation;
  const finished = !!running && running.id === runningId && (!!running.savedAt || running.status === "completed");

  const load = useCallback(async () => {
    try {
      const [simulations, open] = await Promise.all([
        listSimulations(api, "saved", widths),
        // Only for the card on top: History still shows when this fails.
        listSimulations(api, "open", widths).catch((): SimulationDto[] => []),
      ]);
      // It may be saved already while the days unlocked with Neem Plus are made: its own card shows it.
      // Not listed (it finished or failed): kept, so a failed run stays shown.
      if (open[0]) setRunningId(open[0].savedAt ? null : open[0].id);
      const now = Date.now();
      // Coming back to the tab with nothing new: keep the cards shown (refreshed hourly for "New").
      setState((current) =>
        current.status === "ready" && now - current.loadedAt < 60 * 60 * 1000 && sameData(current.simulations, simulations)
          ? current
          : { status: "ready", simulations, loadedAt: now },
      );
    } catch (err) {
      console.warn("Loading history failed:", err);
      setState((current) => (current.status === "ready" ? current : { status: "error" }));
    }
  }, [api, widths.full, widths.thumb]); // eslint-disable-line react-hooks/exhaustive-deps

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Its result exists: its saved card takes its place.
  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [finished, load]);

  // Failed runs stay shown, so the user can open them and retry.
  const runningCard = running && running.id === runningId && !finished ? running : null;

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-6" style={{ paddingTop: insets.top + 12 }}>
        {/* A tab has nothing behind it: Back leads to Home. At the end, the full Skincare Report. */}
        <View className="flex-row items-center justify-between">
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("freeSimulation.back")}
            onPress={() => router.navigate("/home")}
            directional
          />
          <ReportButton onPress={() => router.push(plus ? "/skincare-report" : "/paywall")} />
        </View>

        <View className="mt-5 px-2">
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[36px] leading-[42px] text-heading">
            {t("history.title")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-body-lg text-foreground-muted">
            {t("history.subtitle")}
          </Text>
        </View>

        <ScrollView
          ref={scrollRef}
          className="-mx-6 mt-5 flex-1"
          // Runs behind the floating tab bar; the last card still scrolls clear of it.
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 2, paddingBottom: tabBarSpace + 16 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="gap-4">
            {state.status === "loading" && (
              <SkeletonGroup label={t("simulationFlow.loading")} className="gap-4">
                <SavedSimulationSkeleton />
                <SavedSimulationSkeleton />
              </SkeletonGroup>
            )}
            {state.status === "error" && <ErrorState onRetry={() => void load()} />}
            {state.status === "ready" && runningCard && (
              <Animated.View key={runningCard.id} entering={motion.stagger(0, 120, 80)}>
                <RunningSimulation simulation={runningCard} />
              </Animated.View>
            )}
            {state.status === "ready" &&
              (state.simulations.length === 0 ? (
                !runningCard && <EmptyState />
              ) : (
                state.simulations.map((simulation, i) => (
                  <Animated.View key={simulation.id} entering={motion.stagger(Math.min(i + (runningCard ? 1 : 0), 6), 120, 80)}>
                    <SavedSimulation simulation={simulation} latest={i === 0} now={state.loadedAt} plus={plus} />
                  </Animated.View>
                ))
              ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/**
 * The full Skincare Report, at the top end: a glass capsule that says what it is ("Skincare Report"
 * with a download symbol), the same height as the back button beside it.
 */
function ReportButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale(0.94);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("history.fullReport")}
      hitSlop={8}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
        <GlassSurface radius={999} className="h-10 flex-row items-center gap-2 pe-4 ps-3.5">
          <SymbolView name={{ ios: "arrow.down.doc", android: "download" }} size={16} weight="semibold" tintColor={colors.mark} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[14px] text-heading">
            {t("skincareReport.title")}
          </Text>
        </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}

/**
 * One saved simulation: when it was saved and its state, Day 0 and Day 90 in one split thumbnail with
 * the concerns it was made for, the product used (with the user's photo of it), then its report.
 */
function SavedSimulation({ simulation, latest, now, plus }: { simulation: SimulationDto; latest: boolean; now: number; plus: boolean }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const sources = frameSources(simulation, "thumb", THUMB / HEAD_WIDTH);
  const geometry = simulationGeometry(simulation);
  const savedAt = simulation.savedAt ? new Date(simulation.savedAt) : null;
  const { imageUrl } = simulation.product;
  const product = simulation.product.name ?? simulation.product.brand ?? t("history.latestName");
  const isNew = latest && savedAt !== null && now - savedAt.getTime() < NEW_FOR_MS;
  const savedOn = savedAt?.toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" });
  // The concerns it was made for, strongest first: what the simulation is about.
  const concernNames = [...simulation.profile]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => t(`skinConcerns.${c.concern}`));
  const concerns = concernNames.join(I18nManager.isRTL ? "، " : ", ");
  const open = () => router.push({ pathname: "/simulate/simulation", params: { simulationId: simulation.id, from: "history" } });
  const download = () => router.push(plus ? { pathname: "/skincare-report", params: { simulationId: simulation.id } } : "/paywall");

  return (
    <GlassSurface radius={26} className="px-4 pb-4 pt-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[isNew ? t("history.newBadge") : null, t("history.openLabel", { product }), concerns, savedOn].filter(Boolean).join(", ")}
        // From History the result is only looked at: no routine step at the end of it.
        onPress={open}
      >
        {({ pressed }) => (
          <View style={{ opacity: pressed ? 0.8 : 1 }}>
            <View className="flex-row items-center justify-between gap-3 px-1">
              <View className="flex-row items-center gap-1.5">
                <SymbolView name={{ ios: "calendar", android: "calendar_today" }} size={14} tintColor={colors.foregroundMuted} />
                <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[13px] text-foreground-muted">
                  {savedOn ?? t("history.savedJustNow")}
                </Text>
              </View>
              {isNew ? (
                <View
                  className="h-6 justify-center rounded-full px-2.5"
                  style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
                >
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[11px] uppercase tracking-[0.6px]" style={{ color: colors.onBrand }}>
                    {t("history.newBadge")}
                  </Text>
                </View>
              ) : (
                <View className="h-6 justify-center rounded-full bg-accent/25 px-2.5 dark:bg-accent/30">
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[12px] text-mark">
                    {t("history.completed")}
                  </Text>
                </View>
              )}
            </View>

            <View className="mt-3.5 flex-row items-center gap-3.5">
              <SplitThumb before={sources[0] ?? null} after={sources[LAST_FRAME] ?? null} geometry={geometry} />
              <View className="flex-1">
                <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-display text-[18px] leading-[23px] text-heading">
                  {cardTitle(t, simulation.product)}
                </Text>
                {/* One badge per concern (glass-lite: the card is glass already). */}
                {concernNames.length > 0 && (
                  <View className="mt-2 flex-row flex-wrap gap-1.5">
                    {concernNames.map((name) => (
                      <View key={name} className={`h-6 justify-center rounded-full px-2.5 ${GLASS_LITE}`}>
                        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="font-sans-medium text-[12px] text-heading">
                          {name}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
              <Chevron />
            </View>

            <ProductUsed imageUrl={imageUrl} name={brandOf(simulation.product)} />
          </View>
        )}
      </Pressable>

      {/* This simulation's own report, in the Skincare Report's template. */}
      <View className="mt-3.5">
        <PrimaryButton
          label={t("skincareReport.entryDownload")}
          icon={{ ios: "arrow.down.to.line", android: "download" }}
          onPress={download}
        />
      </View>
    </GlassSurface>
  );
}

/** The product used: the user's own photo of it and its brand, under a hairline. */
function ProductUsed({ imageUrl, name }: { imageUrl: string; name: string | null }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <>
      <View className="mx-1 mt-3.5 h-px bg-accent/30 dark:bg-glass-edge/40" />
      <View className="mt-3 flex-row items-center gap-2.5 px-1">
        <SymbolView name={{ ios: "drop", android: "water_drop" }} size={14} tintColor={colors.foregroundMuted} />
        <Text maxFontSizeMultiplier={1.3} className="font-sans text-[13px] text-foreground-muted">
          {t("history.productUsed")}
        </Text>
        <View className="flex-1 flex-row items-center justify-end gap-2">
          <View className={`overflow-hidden rounded-[8px] ${GLASS_LITE}`} style={{ width: PRODUCT, height: PRODUCT }}>
            <Image
              // Signed URL that changes daily: cached under its stable file path.
              source={{ uri: imageUrl, cacheKey: imageUrl.split("?")[0] }}
              style={{ width: PRODUCT, height: PRODUCT }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
            />
          </View>
          {name && (
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="shrink text-left font-sans-medium text-[13px] text-heading">
              {name}
            </Text>
          )}
        </View>
      </View>
    </>
  );
}

/**
 * The simulation still being made (Neem Plus can leave Preparing while it runs): the saved card's
 * shape, its result still a skeleton, with what's happening, the days made so far and the product.
 * Opens Preparing, which follows the run (or offers to retry the missing days when it failed).
 */
function RunningSimulation({ simulation }: { simulation: SimulationDto }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const failed = simulation.status === "failed";
  const product = simulation.product.name ?? simulation.product.brand ?? t("history.latestName");
  // Days locked behind Neem Plus (the free simulation's Day 30 and 60) aren't made in this run.
  const generated = simulation.frames.filter((f) => f.day !== 0 && f.status !== "locked");
  const ready = generated.filter((f) => f.status === "completed").length;
  const progress = t("preparing.daysReady", { ready, total: generated.length });
  // Only a free simulation has locked days.
  const flow = simulation.locked ? "free" : "plus";
  const open = () => router.push({ pathname: flowPath(flow, "preparing"), params: { simulationId: simulation.id } });

  return (
    <GlassSurface radius={26} className="px-4 pb-4 pt-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[t(failed ? "history.failedLabel" : "history.runningLabel", { product }), progress].join(", ")}
        accessibilityState={{ busy: !failed }}
        onPress={open}
      >
        {({ pressed }) => (
          <SkeletonGroup style={{ opacity: pressed ? 0.8 : 1 }}>
            <View className="flex-row items-center justify-between gap-3 px-1">
              <View className="shrink flex-row items-center gap-1.5">
                <SymbolView name={{ ios: "clock", android: "schedule" }} size={14} tintColor={colors.foregroundMuted} />
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="shrink font-sans-medium text-[13px] text-foreground-muted">
                  {progress}
                </Text>
              </View>
              {failed ? (
                // The theme's danger color at 15%.
                <View className="h-6 justify-center rounded-full px-2.5" style={{ backgroundColor: `${colors.danger}26` }}>
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[12px]" style={{ color: colors.danger }}>
                    {t("history.failedBadge")}
                  </Text>
                </View>
              ) : (
                <View className="h-6 flex-row items-center gap-1.5 rounded-full bg-accent/25 px-2.5 dark:bg-accent/30">
                  <PulseDots size={4} />
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-medium text-[12px] text-mark">
                    {t("history.running")}
                  </Text>
                </View>
              )}
            </View>

            <View className="mt-3.5 flex-row items-center gap-3.5">
              {failed ? (
                <View className={`items-center justify-center rounded-[20px] ${GLASS_LITE}`} style={{ width: THUMB, height: THUMB }}>
                  <SymbolView name={{ ios: "exclamationmark.arrow.circlepath", android: "sync_problem" }} size={26} tintColor={colors.danger} />
                </View>
              ) : (
                <Skeleton width={THUMB} height={THUMB} radius={20} />
              )}
              <View className="flex-1">
                <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-display text-[18px] leading-[23px] text-heading">
                  {t(failed ? "history.failedTitle" : "history.runningTitle")}
                </Text>
                <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[19px] text-foreground-muted">
                  {t(failed ? "history.failedBody" : "history.runningBody")}
                </Text>
              </View>
              <Chevron />
            </View>

            <ProductUsed imageUrl={simulation.product.imageUrl} name={brandOf(simulation.product)} />

            {/* Where its report button will be. */}
            {!failed && (
              <View className="mt-3.5">
                <Skeleton height={56} radius={28} />
              </View>
            )}
          </SkeletonGroup>
        )}
      </Pressable>
    </GlassSurface>
  );
}

/**
 * Day 0 and Day 90 in one square: the start half shows Day 0, the end half Day 90, split by a thin
 * cream line (in Arabic, Day 0 is on the right). Both frames share the face's framing.
 */
function SplitThumb({ before, after, geometry }: { before: ImageSource | null; after: ImageSource | null; geometry: FaceGeometry }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const rtl = I18nManager.isRTL;
  const imageWidth = THUMB / HEAD_WIDTH;
  const imageHeight = imageWidth * geometry.aspect;
  const top = THUMB / 2 - imageHeight * ((geometry.top + geometry.chin) / 2);
  const left = (THUMB - imageWidth) / 2;
  const style = { position: "absolute", top, left, width: imageWidth, height: imageHeight } as const;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("history.latestLabel")}
      className={`overflow-hidden rounded-[20px] ${GLASS_LITE}`}
      style={{ width: THUMB, height: THUMB, backgroundColor: geometry.background }}
    >
      {before && <Image source={before} style={style} contentFit="contain" cachePolicy="memory-disk" transition={200} />}
      {after && (
        // The end half (physical sides: the right in LTR, the left in Arabic).
        <View className="absolute bottom-0 top-0 overflow-hidden" style={{ width: THUMB / 2, ...(rtl ? { left: 0 } : { right: 0 }) }}>
          <Image source={after} style={{ ...style, left: rtl ? left : left - THUMB / 2 }} contentFit="contain" cachePolicy="memory-disk" transition={200} />
        </View>
      )}
      <View className="absolute bottom-0 top-0 w-[1.5px]" style={{ left: THUMB / 2 - 0.75, backgroundColor: colors.onPhoto, opacity: 0.9 }} />
    </View>
  );
}

function Chevron() {
  const colors = useThemeColors();
  return (
    <SymbolView
      name={{ ios: "chevron.right", android: "chevron_right" }}
      size={14}
      weight="semibold"
      tintColor={colors.foregroundMuted}
      style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
    />
  );
}

/** A saved simulation on its way: the card's own shape (date, thumbnail and lines, product, button). */
function SavedSimulationSkeleton() {
  return (
    <GlassSurface radius={26} className="px-4 pb-4 pt-4">
      <View className="flex-row justify-between px-1">
        <Skeleton width={110} height={13} radius={7} />
        <Skeleton width={72} height={22} radius={11} />
      </View>
      <View className="mt-3.5 flex-row items-center gap-3.5">
        <Skeleton width={THUMB} height={THUMB} radius={20} />
        <View className="flex-1 gap-2">
          <Skeleton width="65%" height={16} radius={8} />
          <Skeleton width="85%" height={12} radius={6} />
        </View>
      </View>
      <View className="mx-1 mt-3.5 h-px bg-accent/30 dark:bg-glass-edge/40" />
      <View className="mt-3 flex-row items-center justify-between px-1">
        <Skeleton width={100} height={12} radius={6} />
        <Skeleton width={120} height={PRODUCT} radius={8} />
      </View>
      <View className="mt-3.5">
        <Skeleton height={56} radius={28} />
      </View>
    </GlassSurface>
  );
}

function EmptyState() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <GlassSurface radius={26} className="items-center px-6 py-8">
      <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={28} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
        {t("history.emptyTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("history.emptyBody")}
      </Text>
    </GlassSurface>
  );
}
