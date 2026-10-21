import { Image } from "expo-image";
import { router, useFocusEffect, useScrollToTop } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ProBadge } from "@/components/paywall/pro-badge";
import { FaceThumb } from "@/components/simulation/face-thumb";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { TabScreen } from "@/components/tabs/tab-screen";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { useApi } from "@/lib/api";
import { usePlus } from "@/lib/purchases";
import { listSimulations, type SimulationDto, useImageWidths } from "@/lib/simulation-client";
import { frameSources, simulationGeometry } from "@/lib/simulation-frames";
import { LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const THUMB = 104;
const PRODUCT = 48;
// The newest simulation wears a "New" badge for this long after it was saved.
const NEW_FOR_MS = 48 * 60 * 60 * 1000;

/** History tab: saved simulations, newest first, each reopening its timeline; or an empty state. */
export default function History() {
  const { t } = useTranslation();
  const motion = useMotion();
  const api = useApi();
  const widths = useImageWidths();
  const tabBarSpace = useTabBarSpace();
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
      setState({ status: "ready", simulations, loadedAt: Date.now() });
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
    <TabScreen title={t("history.title")} subtitle={t("history.subtitle")} scrollsUnderTabBar>
      <ScrollView
        ref={scrollRef}
        className="-mx-6 mt-6 flex-1"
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
          {state.status === "error" && (
            <ErrorState onRetry={() => void load()} />
          )}
          {state.status === "ready" && (
            <Animated.View entering={motion.stagger(0, 120, 80)}>
              <ReportEntry />
            </Animated.View>
          )}
          {state.status === "ready" &&
            (state.simulations.length === 0 ? (
              <EmptyState />
            ) : (
              state.simulations.map((simulation, i) => (
                <Animated.View key={simulation.id} entering={motion.stagger(Math.min(i + 1, 6), 120, 80)}>
                  <SavedSimulation simulation={simulation} latest={i === 0} now={state.loadedAt} />
                </Animated.View>
              ))
            ))}
        </View>
      </ScrollView>
    </TabScreen>
  );
}

/**
 * One saved simulation: when it was saved (the newest one also says "New" for a while), Day 0 →
 * Day 90 side by side, then the product with its photo. Opens its timeline.
 */
function SavedSimulation({ simulation, latest, now }: { simulation: SimulationDto; latest: boolean; now: number }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const sources = frameSources(simulation, "thumb", THUMB / 0.72);
  const geometry = simulationGeometry(simulation);
  const savedAt = simulation.savedAt ? new Date(simulation.savedAt) : null;
  const { name, brand, imageUrl } = simulation.product;
  const title = name ?? brand ?? t("history.latestName");
  const isNew = latest && savedAt !== null && now - savedAt.getTime() < NEW_FOR_MS;
  const savedOn = savedAt?.toLocaleDateString(i18n.language, { day: "numeric", month: "short", year: "numeric" });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[isNew ? t("history.newBadge") : null, t("history.openLabel", { product: title }), savedOn].filter(Boolean).join(", ")}
      // From History the result is only looked at: no routine step at the end of it.
      onPress={() => router.push({ pathname: "/simulate/simulation", params: { simulationId: simulation.id, from: "history" } })}
    >
      {({ pressed }) => (
        <GlassSurface radius={26} className="px-5 pb-4 pt-4" style={{ opacity: pressed ? 0.85 : 1 }}>
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-1.5">
              <SymbolView name={{ ios: "calendar", android: "calendar_today" }} size={14} tintColor={colors.foregroundMuted} />
              <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[13px] text-foreground-muted">
                {savedOn ? t("history.savedOn", { date: savedOn }) : t("history.savedJustNow")}
              </Text>
            </View>
            {isNew && (
              <View
                className="h-6 justify-center rounded-full px-2.5"
                style={{ experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` }}
              >
                <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[11px] uppercase tracking-[0.6px]" style={{ color: colors.onBrand }}>
                  {t("history.newBadge")}
                </Text>
              </View>
            )}
          </View>

          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={t("history.latestLabel")}
            className="mt-4 flex-row items-center justify-center gap-4"
          >
            <DayFace source={sources[0]} geometry={geometry} label={t("simulation.day", { day: 0 })} />
            <View className={`h-9 w-9 items-center justify-center rounded-full ${GLASS_LITE}`}>
              <SymbolView
                name={{ ios: "arrow.right", android: "arrow_forward" }}
                size={15}
                weight="semibold"
                tintColor={colors.mark}
                style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
              />
            </View>
            <DayFace source={sources[LAST_FRAME]} geometry={geometry} label={t("simulation.day", { day: 90 })} />
          </View>

          {/* The product: its photo, name and brand. */}
          <View className="mx-1 mt-4 h-px bg-accent/30 dark:bg-glass-edge/40" />
          <View className="mt-3.5 flex-row items-center gap-3">
            <View className={`overflow-hidden rounded-[14px] ${GLASS_LITE}`} style={{ width: PRODUCT, height: PRODUCT }}>
              <Image
                // Signed URL that changes daily: cached under its stable file path.
                source={{ uri: imageUrl, cacheKey: imageUrl.split("?")[0] }}
                style={{ width: PRODUCT, height: PRODUCT }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={200}
              />
            </View>
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-display text-[18px] leading-[23px] text-heading">
                {title}
              </Text>
              {brand && name && (
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                  {brand}
                </Text>
              )}
            </View>
            <SymbolView
              name={{ ios: "chevron.right", android: "chevron_right" }}
              size={14}
              weight="semibold"
              tintColor={colors.foregroundMuted}
              style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
            />
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

/**
 * The Skincare Report: the user's profile, products and saved simulations as a PDF (same sheet as the
 * menu's). Neem Plus: for Neem Free it wears the Plus badge and opens the plans.
 */
function ReportEntry() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const isPro = usePlus();
  const open = () => router.push(isPro ? "/skincare-report" : "/paywall");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("skincareReport.entryTitle")}. ${t("skincareReport.entryBody")}`}
      accessibilityHint={t("skincareReport.entryAction")}
      onPress={open}
    >
      {({ pressed }) => (
        <GlassSurface radius={24} className="px-4 pb-3.5 pt-3.5" style={{ opacity: pressed ? 0.9 : 1 }}>
          <View className="flex-row items-center gap-3.5">
            <View className={`h-11 w-11 items-center justify-center rounded-full ${GLASS_LITE}`}>
              <SymbolView name={{ ios: "doc.richtext", android: "picture_as_pdf" }} size={20} tintColor={colors.mark} />
            </View>
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[17px] leading-[22px] text-heading">
                {t("skincareReport.entryTitle")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                {t("skincareReport.entryBody")}
              </Text>
            </View>
            {/* Neem Free: the Plus badge says where it lives. */}
            {!isPro && <ProBadge />}
          </View>

          {/* The action, so the card reads as something to download: the choices, then Download PDF. */}
          <View className="mx-1 mt-3.5 h-px bg-accent/30 dark:bg-glass-edge/40" />
          <View className="mt-3 flex-row items-center gap-3">
            <Text maxFontSizeMultiplier={1.3} numberOfLines={2} className="flex-1 text-left font-sans text-[12px] leading-[16px] text-foreground-muted">
              {t("skincareReport.entryOptions")}
            </Text>
            <PrimaryButton compact label={t("skincareReport.entryDownload")} icon={{ ios: "arrow.down.to.line", android: "download" }} onPress={open} />
          </View>
        </GlassSurface>
      )}
    </Pressable>
  );
}

function DayFace({
  source,
  geometry,
  label,
}: {
  source: Parameters<typeof FaceThumb>[0]["source"] | undefined;
  geometry: ReturnType<typeof simulationGeometry>;
  label: string;
}) {
  return (
    <View className="items-center">
      <FaceThumb source={source ?? null} geometry={geometry} size={THUMB} radius={22} />
      <Text maxFontSizeMultiplier={1.3} className="mt-2 font-sans-medium text-[14px] text-heading">
        {label}
      </Text>
    </View>
  );
}

/** A saved simulation on its way: the card's own shape (date, Day 0 → Day 90, product). */
function SavedSimulationSkeleton() {
  return (
    <GlassSurface radius={26} className="px-5 pb-4 pt-4">
      <Skeleton width={128} height={13} radius={7} />
      <View className="mt-4 flex-row items-center justify-center gap-4">
        <View className="items-center gap-2">
          <Skeleton width={THUMB} height={THUMB} radius={22} />
          <Skeleton width={46} height={12} radius={6} />
        </View>
        <Skeleton width={36} height={36} radius={18} />
        <View className="items-center gap-2">
          <Skeleton width={THUMB} height={THUMB} radius={22} />
          <Skeleton width={46} height={12} radius={6} />
        </View>
      </View>
      <View className="mx-1 mt-4 h-px bg-accent/30 dark:bg-glass-edge/40" />
      <View className="mt-3.5 flex-row items-center gap-3">
        <Skeleton width={PRODUCT} height={PRODUCT} radius={14} />
        <View className="flex-1 gap-2">
          <Skeleton width="70%" height={15} radius={8} />
          <Skeleton width="40%" height={11} radius={6} />
        </View>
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
