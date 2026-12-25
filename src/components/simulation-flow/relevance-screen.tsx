import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Fragment, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { openAiReport } from "@/lib/ai-report";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { currentLanguage } from "@/i18n";
import { ApiError, useApi } from "@/lib/api";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { useMedicalDisclaimer } from "@/lib/medical-disclaimer";
import type { ConcernRelevance } from "@/lib/product-analysis";
import {
  createListingScan,
  latestSkinProfile,
  listSimulations,
  loadScan,
  newRequestId,
  type ProductScanDto,
  scanRelevance,
  startSimulation,
  useImageWidths,
} from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import { useThemeColors } from "@/theme/colors";
import { EASE_OUT, useCountUp, useMotion } from "@/theme/motion";

import { alertFlowError } from "./flow-errors";
import { MedicalDisclaimerSheet } from "./medical-disclaimer-sheet";
import { matchLabel } from "./product-analysis-screen";
import { ProductCard, ReportLink, SectionTitle, StatusPill } from "./parts";

/**
 * Product & skin relevance: how the product lines up with each concern of the profile (a match
 * that only the label's ingredients or claims can earn), labelled as AI-based and not medical
 * advice. Continue starts the simulation; repeated taps reuse one request, so only one is made.
 * Simulating a marketplace product (the draft's listing), this is where its scan is made, from the
 * catalog's facts; opened from the product page it also finds the skin profile to use (or goes to
 * describing the skin first, when there is none yet).
 */
export function RelevanceScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const widths = useImageWidths();
  const draft = useFreeSimulationDraft();
  const params = useLocalSearchParams<{ scanId?: string; profileId?: string }>();
  const { listing, setListingScanId } = draft;
  const scanId = params.scanId ?? listing?.scanId ?? null;
  // From the product page: the latest confirmed profile (looked up below).
  const [foundProfile, setFoundProfile] = useState<string | null>(null);
  const profileId = params.profileId ?? foundProfile;
  const [scan, setScan] = useState<ProductScanDto | null>(null);
  const [failed, setFailed] = useState(false);
  // The listing can't be simulated (taken off sale, or not confirmed for simulation): no retry.
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [starting, setStarting] = useState(false);
  // One request per scan and profile: a second tap (or a retry after a lost answer) is the same request.
  const [requestId] = useState(newRequestId);
  // Before the first simulation: the one-time "not medical advice" acknowledgement.
  const disclaimer = useMedicalDisclaimer();
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(flowPath(flow, "analysis")));

  // Opened from a product page without a profile: the one simulations start from, or describe first.
  useEffect(() => {
    if (params.profileId || !listing) return;
    let cancelled = false;
    latestSkinProfile(api)
      .then((profile) => {
        if (cancelled) return;
        if (profile) setFoundProfile(profile.id);
        else router.replace(flowPath(flow, "describe"));
      })
      .catch((err: unknown) => {
        console.warn("Loading the skin profile failed:", err);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [api, flow, params.profileId, listing, attempt]);

  useEffect(() => {
    if (!profileId || (!scanId && !listing)) return;
    let cancelled = false;
    (async () => {
      try {
        let id = scanId;
        if (!id && listing) {
          // The listing's scan, made once per request (a retry or a relaunch gets the same one).
          const made = await createListingScan(api, { requestId: listing.requestId, slug: listing.slug, thumb: widths.thumb });
          if (cancelled) return;
          setListingScanId(listing.slug, made.id);
          // Recorded with the step, so the flow reopens here with it.
          router.setParams({ scanId: made.id });
          id = made.id;
        }
        if (!id) return;
        let loaded = await loadScan(api, id, widths.thumb);
        if (!loaded.relevance || loaded.relevanceProfileId !== profileId || loaded.relevance.locale !== currentLanguage()) {
          // The product shows at once (its name, brand and photo); the relevance is written meanwhile.
          if (cancelled) return;
          setScan({ ...loaded, relevance: null });
          loaded = await scanRelevance(api, id, profileId, widths.thumb);
        }
        if (!cancelled) setScan(loaded);
      } catch (err) {
        console.warn("Loading relevance failed:", err);
        if (cancelled) return;
        if (err instanceof ApiError && (err.code === "not_found" || err.code === "not_simulatable")) setUnavailable(true);
        else setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // The listing's request id, not the object: setting its scan id doesn't start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, scanId, profileId, listing?.slug, listing?.requestId, widths.thumb, attempt]);

  // `acknowledged`: called from the disclaimer sheet, before the account shows it accepted.
  const start = async (acknowledged = false) => {
    if (!scan || !profileId || starting) return;
    if (disclaimer.needed && !acknowledged) {
      setDisclaimerOpen(true);
      return;
    }
    setStarting(true);
    try {
      const simulation = await startSimulation(api, { requestId, skinProfileId: profileId, productScanId: scan.id }, widths);
      router.push({ pathname: flowPath(flow, "preparing"), params: { simulationId: simulation.id } });
    } catch (err) {
      if (err instanceof ApiError && err.code === "plus_required") {
        router.push("/paywall");
      } else if (err instanceof ApiError && err.code === "simulation_in_progress") {
        // One simulation at a time: take the user to the one already running.
        const [open] = await listSimulations(api, "open", widths).catch(() => []);
        if (open) router.push({ pathname: flowPath(flow, "preparing"), params: { simulationId: open.id } });
        else alertFlowError(t, err, "start-simulation");
      } else {
        alertFlowError(t, err, "start-simulation");
      }
    } finally {
      setStarting(false);
    }
  };

  const relevance = scan?.relevance ?? null;
  const ranked = relevance ? [...relevance.concerns].sort((a, b) => b.match - a.match) : [];

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <StepHeader title={t("relevance.title")} subtitle={t("relevance.subtitle")} onBack={flow === "plus" ? goBack : undefined} />

        <View className="mt-5" style={{ paddingHorizontal: STEP_PADDING_X }}>
          <ProductCard
            photoUri={draft.productPhoto?.uri ?? scan?.imageUrl ?? null}
            product={scan?.product ?? null}
            badge={
              relevance ? (
                <StatusPill tone={relevance.score >= 5 ? "good" : "muted"} label={t(`relevance.level.${matchLabel(relevance.score)}`)} />
              ) : undefined
            }
          />

          {!relevance && !failed && !unavailable && (
            // The match on its way: the section and its rows (concern, %, bar, note) in their places.
            <SkeletonGroup label={t("simulationFlow.loading")}>
              <View className="mt-6">
                <Skeleton width={150} height={18} radius={9} />
              </View>
              <GlassSurface radius={16} className="mt-3 px-4 py-2">
                {[0, 1, 2].map((i) => (
                  <View key={i}>
                    {i > 0 && <View className="h-px bg-accent/30 dark:bg-glass-edge/60" />}
                    <View className="py-3">
                      <View className="flex-row items-center justify-between">
                        <Skeleton width="45%" height={14} radius={7} />
                        <Skeleton width={34} height={12} radius={6} />
                      </View>
                      <Skeleton height={5} radius={3} className="mt-2.5" />
                      <View className="mt-2">
                        <Skeleton width="80%" height={11} radius={6} />
                      </View>
                    </View>
                  </View>
                ))}
              </GlassSurface>
            </SkeletonGroup>
          )}
          {unavailable && (
            <View className="mt-6">
              <ErrorState
                reason="notFound"
                title={t("relevance.listingGoneTitle")}
                body={t("relevance.listingGone")}
                // The free flow has no way back: this is the way out, to other products.
                backLabel={t("market.cart.explore")}
                onBack={() => {
                  draft.clearListing();
                  router.dismissTo("/explore");
                }}
              />
            </View>
          )}
          {failed && !relevance && (
            <View className="mt-6">
              <ErrorState
                onRetry={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
              />
            </View>
          )}

          {relevance && (
            <>
              <Animated.View entering={motion.rise(0)}>
                <SectionTitle>{t("relevance.mostRelevant")}</SectionTitle>
              </Animated.View>
              <Animated.View entering={motion.rise(80, 20)}>
                <GlassSurface radius={16} className="mt-3 px-4 py-2">
                  {ranked.map((item, i) => (
                    <Fragment key={item.concern}>
                      {i > 0 && <View className="h-px bg-accent/30 dark:bg-glass-edge/60" />}
                      <MatchRow item={item} index={i} />
                    </Fragment>
                  ))}
                </GlassSurface>
              </Animated.View>

              {relevance.summary !== "" && (
                <Animated.View entering={motion.rise(BAR_DELAY + ranked.length * BAR_STEP + 200)}>
                  <GlassSurface radius={16} className="mt-5 flex-row items-center gap-3.5 px-5 py-4">
                    {/* Sage wash: the note reads as guidance. */}
                    <View pointerEvents="none" className="absolute inset-0 rounded-[22px] bg-accent/25 dark:bg-highlight/50" />
                    <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={22} tintColor={colors.mark} />
                    <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
                      {relevance.summary}
                    </Text>
                  </GlassSurface>
                </Animated.View>
              )}
              <Text maxFontSizeMultiplier={1.3} className="mt-3 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
                {t("relevance.disclaimer")}
              </Text>
              {/* The score and its reasons are AI output: they can be reported from here. */}
              {scan && (
                <ReportLink
                  label={t("relevance.reportProblem")}
                  onPress={() => openAiReport({ about: "relevance", id: scan.id, label: scan.product.name ?? scan.product.brand })}
                />
              )}
            </>
          )}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: STEP_PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>
        <PrimaryButton label={t("relevance.continue")} onPress={() => void start()} loading={starting} disabled={!relevance} />
      </View>

      {disclaimerOpen && (
        <MedicalDisclaimerSheet
          onClose={() => setDisclaimerOpen(false)}
          onAccept={() => {
            setDisclaimerOpen(false);
            disclaimer.accept();
            void start(true);
          }}
        />
      )}
    </View>
  );
}

// The match bars fill one after another; each percentage counts up with its bar.
const BAR_DELAY = 260;
const BAR_STEP = 120;
const BAR_MS = 950;

/** One concern: name, match % and a bar that fills when the list appears. */
function MatchRow({ item, index }: { item: ConcernRelevance; index: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(reduceMotion ? item.match : 0);
  useEffect(() => {
    fill.value = reduceMotion
      ? item.match
      : withDelay(BAR_DELAY + index * BAR_STEP, withTiming(item.match, { duration: BAR_MS, easing: EASE_OUT }));
  }, [fill, item.match, index, reduceMotion]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value}%` }));
  // The percentage counts up with its bar.
  const shown = useCountUp(item.match, { duration: BAR_MS, delay: BAR_DELAY + index * BAR_STEP });
  const name = t(`skinConcerns.${item.concern}`);

  return (
    <View accessible accessibilityLabel={t("relevance.rowLabel", { concern: name, match: item.match, note: item.note })} className="py-3">
      <View className="flex-row items-center">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans-medium text-[15px] text-heading">
          {name}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[13px] text-foreground-muted" style={{ fontVariant: ["tabular-nums"] }}>
          {Math.round(shown)}%
        </Text>
      </View>
      <View className="mt-2 h-[5px] overflow-hidden rounded-full bg-accent/25 dark:bg-surface-muted">
        <Animated.View className="h-full rounded-full" style={[{ backgroundColor: colors.mark }, fillStyle]} />
      </View>
      {item.note !== "" && (
        <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[12px] leading-[17px] text-foreground-muted">
          {item.note}
        </Text>
      )}
    </View>
  );
}
