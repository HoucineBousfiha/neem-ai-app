import { Image, type ImageSource } from "expo-image";
import { router, useFocusEffect, useScrollToTop } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import type { FaceGeometry } from "@/components/simulation/compare-viewer";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useApi } from "@/lib/api";
import { usePlus } from "@/lib/purchases";
import { remoteImages } from "@/lib/remote-images";
import { sameData } from "@/lib/same-data";
import { listSimulations, type SimulationDto, useImageWidths } from "@/lib/simulation-client";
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

/**
 * History tab: saved simulations, newest first. Each card reopens its timeline and downloads its own
 * report (the Skincare Report's template, for that one simulation); the button at the top end makes
 * the full Skincare Report. Both are Neem Plus: Neem Free sees the plans.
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

  const load = useCallback(async () => {
    try {
      const simulations = await listSimulations(api, "saved", widths);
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
            {state.status === "ready" &&
              (state.simulations.length === 0 ? (
                <EmptyState />
              ) : (
                state.simulations.map((simulation, i) => (
                  <Animated.View key={simulation.id} entering={motion.stagger(Math.min(i, 6), 120, 80)}>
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
  const concerns = [...simulation.profile]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => t(`skinConcerns.${c.concern}`))
    .join(I18nManager.isRTL ? "، " : ", ");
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
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-display text-[18px] leading-[23px] text-heading">
                  {t("history.cardTitle")}
                </Text>
                {concerns ? (
                  <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="mt-1 text-left font-sans text-[14px] leading-[19px] text-foreground-muted">
                    {concerns}
                  </Text>
                ) : null}
              </View>
              <Chevron />
            </View>

            {/* The product used: the user's own photo of it and its name. */}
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
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="shrink text-left font-sans-medium text-[13px] text-heading">
                  {product}
                </Text>
              </View>
            </View>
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
