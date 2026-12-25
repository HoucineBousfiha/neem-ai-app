import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { Skeleton, SkeletonGroup, SkeletonText } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { openAiReport } from "@/lib/ai-report";
import { ApiError, useApi } from "@/lib/api";
import type { Evidence } from "@/lib/product-analysis";
import { useSimulation } from "@/lib/simulation-client";
import { GENERATED_DAYS } from "@/lib/simulation-plan";
import type { SimulationInsightsDto } from "@/lib/server/simulations";
import { type ConcernInsight, reductionPercent } from "@/lib/timeline-insights";
import { useThemeColors } from "@/theme/colors";
import { EASE_OUT, useMotion } from "@/theme/motion";

import { ReportLink, SectionTitle } from "./parts";

const EVIDENCE_ICON: Record<Evidence, SymbolViewProps["name"]> = {
  ingredient: { ios: "flask", android: "science" },
  claim: { ios: "text.quote", android: "format_quote" },
  category: { ios: "square.grid.2x2", android: "category" },
  none: { ios: "minus.circle", android: "do_not_disturb_on" },
};

// The day bars fill one card after another, left to right in reading order.
const BAR_DELAY = 240;
const BAR_STEP = 90;
const BAR_MS = 850;

/**
 * Detailed timeline insights (Neem Plus): for each concern of the simulation's skin profile, how much
 * fades by Day 30, 60 and 90, what on the label that rests on, and how quickly such a concern tends to
 * respond. Read from the simulation's own plan and relevance (GET /api/simulations/<id>/insights), so
 * it always matches the images. Neem Free reaching it (a link from before a subscription lapsed) goes
 * to the paywall instead.
 */
export function InsightsScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const api = useApi();
  const { simulationId } = useLocalSearchParams<{ simulationId: string }>();
  const { simulation } = useSimulation(simulationId);
  const [insights, setInsights] = useState<SimulationInsightsDto | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api(`/api/simulations/${simulationId}/insights`)
      .then((response) => response.json() as Promise<SimulationInsightsDto>)
      .then((data) => live && setInsights(data))
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiError && err.code === "plus_required") return router.replace("/paywall");
        setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [api, simulationId, attempt]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/simulate/timeline-summary", params: { simulationId } }));
  const total = insights?.concerns.length ?? 0;
  const product = simulation?.product;

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <StepHeader title={t("insights.title")} subtitle={t("insights.subtitle")} onBack={goBack} />

        <View className="mt-5" style={{ paddingHorizontal: STEP_PADDING_X }}>
          {!insights && !failed && (
            <SkeletonGroup label={t("simulationFlow.loading")}>
              <GlassSurface radius={16} className="px-5 py-4">
                <Skeleton width={120} height={30} radius={10} />
                <View className="mt-3">
                  <SkeletonText lines={2} lineHeight={12} gap={8} />
                </View>
              </GlassSurface>
              {[0, 1].map((i) => (
                <View key={i} className={`mt-4 rounded-[24px] p-4 ${GLASS_LITE}`}>
                  <Skeleton width="40%" height={16} radius={8} />
                  <View className="mt-4 flex-row gap-3">
                    {GENERATED_DAYS.map((day) => (
                      <View key={day} className="flex-1">
                        <Skeleton height={6} radius={3} />
                      </View>
                    ))}
                  </View>
                  <View className="mt-4">
                    <SkeletonText lines={2} lineHeight={11} gap={7} />
                  </View>
                </View>
              ))}
            </SkeletonGroup>
          )}
          {failed && !insights && (
            <ErrorState
              onRetry={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            />
          )}

          {insights && (
            <>
              <Animated.View entering={motion.rise(0, 18)}>
                <GlassSurface radius={16} className="px-5 py-4">
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-foreground-muted">
                    {product?.name ?? product?.brand ?? t("insights.overall")}
                  </Text>
                  <View className="mt-1 flex-row items-baseline gap-2">
                    <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[24px] leading-[31px] text-heading" style={{ fontVariant: ["tabular-nums"] }}>
                      {t("insights.score", { score: insights.score.toFixed(1) })}
                    </Text>
                    <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] text-foreground-muted">
                      {t("insights.targeted", { targeted: insights.targeted, total })}
                    </Text>
                  </View>
                  {insights.summary !== "" && (
                    <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[14px] leading-[20px] text-foreground">
                      {insights.summary}
                    </Text>
                  )}
                  {insights.conservative && (
                    <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
                      {t("timelineSummary.noteConservative")}
                    </Text>
                  )}
                </GlassSurface>
              </Animated.View>

              <Animated.View entering={motion.rise(80)}>
                <SectionTitle>{t("insights.byConcern")}</SectionTitle>
              </Animated.View>
              {insights.concerns.map((item, i) => (
                <Animated.View key={item.concern} entering={motion.stagger(i, 140, 90)}>
                  <ConcernCard item={item} index={i} />
                </Animated.View>
              ))}

              <View className="mt-5 flex-row items-start gap-2.5">
                <SymbolView name={{ ios: "info.circle", android: "info" }} size={16} tintColor={colors.foregroundMuted} />
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
                  {t("insights.disclaimer")}
                </Text>
              </View>
              {/* The match notes are AI output: they can be reported from here. */}
              {simulation && (
                <ReportLink
                  label={t("insights.reportProblem")}
                  onPress={() => openAiReport({ about: "relevance", id: simulation.product.scanId, label: simulation.product.name ?? simulation.product.brand })}
                />
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** One concern: severity and areas, the three days' change, the label evidence, the pace and the note. */
function ConcernCard({ item, index }: { item: ConcernInsight; index: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const name = t(`skinConcerns.${item.concern}`);
  const severity = t(`skinProfile.severity.${item.severity}`);
  const changed = item.reduction[90] > 0;
  const dayText = (day: (typeof GENERATED_DAYS)[number]) =>
    item.reduction[day] > 0 ? t("insights.less", { percent: reductionPercent(item.reduction[day]) }) : t("insights.noChange");
  const areas = item.areas.map((a) => t(`skincareReport.pdf.areas.${a}`)).join(", ");

  return (
    <View className={`mt-3 rounded-[24px] px-4 pb-4 pt-3.5 ${GLASS_LITE}`}>
      <View
        accessible
        accessibilityLabel={t("insights.rowLabel", {
          concern: name,
          severity,
          d30: dayText(30),
          d60: dayText(60),
          d90: dayText(90),
        })}
      >
        <View className="flex-row items-center gap-2">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-semibold text-[16px] text-heading">
            {name}
          </Text>
          <View className="rounded-full bg-accent/30 px-2.5 py-1 dark:bg-surface-muted">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-heading">
              {severity}
            </Text>
          </View>
        </View>
        {areas !== "" && (
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
            {areas}
          </Text>
        )}

        <View className="mt-3.5 flex-row gap-3">
          {GENERATED_DAYS.map((day, d) => (
            <View key={day} className="flex-1">
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[12px] text-foreground-muted">
                {t("simulation.day", { day })}
              </Text>
              <DayBar value={item.reduction[day]} delay={BAR_DELAY + index * BAR_STEP + d * 120} />
              <Text
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                className={`mt-1 text-left font-sans-medium text-[13px] ${item.reduction[day] > 0 ? "text-heading" : "text-foreground-muted"}`}
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {dayText(day)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View className="mt-3.5 h-px bg-accent/30 dark:bg-glass-edge/60" />

      <Line icon={EVIDENCE_ICON[item.evidence]} color={colors.mark}>
        {t(`insights.evidence.${item.evidence}`)}
        {item.evidence !== "none" && ` · ${t("insights.match", { match: item.match })}`}
        {item.basis.length > 0 && `\n${t("insights.basis", { basis: item.basis.join(", ") })}`}
      </Line>
      <Line icon={{ ios: "clock", android: "schedule" }} color={colors.foregroundMuted}>
        {changed ? t(`insights.pace.${item.pace}`) : t("insights.unchanged")}
      </Line>
      {item.note !== "" && (
        <Text maxFontSizeMultiplier={1.3} className="mt-2.5 text-left font-sans text-[13px] leading-[19px] text-foreground">
          {item.note}
        </Text>
      )}
    </View>
  );
}

function Line({ icon, color, children }: { icon: SymbolViewProps["name"]; color: string; children: React.ReactNode }) {
  return (
    <View className="mt-2.5 flex-row items-start gap-2.5">
      <View className="pt-0.5">
        <SymbolView name={icon} size={15} tintColor={color} />
      </View>
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[13px] leading-[19px] text-foreground-muted">
        {children}
      </Text>
    </View>
  );
}

/** A day's share of the concern gone, filling from the start edge (the right in Arabic). */
function DayBar({ value, delay }: { value: number; delay: number }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const target = value * 100;
  const fill = useSharedValue(reduceMotion ? target : 0);
  useEffect(() => {
    fill.value = reduceMotion ? target : withDelay(delay, withTiming(target, { duration: BAR_MS, easing: EASE_OUT }));
  }, [fill, target, delay, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value}%` }));

  return (
    <View className="mt-1.5 h-[6px] overflow-hidden rounded-full bg-accent/25 dark:bg-surface-muted">
      <Animated.View className="h-full rounded-full" style={[{ backgroundColor: colors.mark }, fillStyle]} />
    </View>
  );
}
