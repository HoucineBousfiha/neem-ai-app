import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Image } from "@/components/app-image";
import { FaceModelPicker, useFaceModelChoice } from "@/components/free-simulation/face-model-picker";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { LevelChoice } from "@/components/simulate/level-choice";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { ApiError, useApi } from "@/lib/api";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { remoteImages } from "@/lib/remote-images";
import { createListingScan, latestSkinProfile, listSimulations, loadScan, newRequestId, type ProductScanDto, useImageWidths } from "@/lib/simulation-client";
import { flowPath } from "@/lib/simulation-flow";
import { type FocusAnswers, focusProfile, suggestedAnswers } from "@/lib/simulation-focus";
import type { ProfileConcern } from "@/lib/skin-profile";
import { useKeepToTry } from "@/lib/to-try";
import { useSimulationAllowance } from "@/lib/use-simulation-allowance";
import { useThemeColors } from "@/theme/colors";

import { ProductCard, SecondaryButton, SectionTitle } from "./parts";
import { useStartSimulationRun } from "./use-start-run";

const FACE = { width: 58, height: 76 };

/**
 * "See it on me" (PLAN.md 7.15): the one step between a product and its simulation. What the product
 * is for is already known, so the person only says how much of it they have, and on which face. A
 * marketplace product comes by its slug (`?listing=`), a photographed one by its scan (`?scanId=`).
 * A product that doesn't say what it is for goes on to describing the skin instead.
 */
export function FocusScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const api = useApi();
  const widths = useImageWidths();
  const draft = useFreeSimulationDraft();
  const { setListingScanId } = draft;
  const params = useLocalSearchParams<{ scanId?: string; listing?: string }>();
  // The draft's listing carries the request id: its scan is made once.
  const listing = params.scanId || (params.listing && draft.listing?.slug !== params.listing) ? null : draft.listing;
  const scanId = params.scanId ?? listing?.scanId ?? null;

  const [scan, setScan] = useState<ProductScanDto | null>(null);
  const [problem, setProblem] = useState<"failed" | "unavailable" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [skin, setSkin] = useState<ProfileConcern[]>([]);
  const [chosen, setChosen] = useState<FocusAnswers>({});
  const [seenId, setSeenId] = useState<string | null>(null);
  const [visits, setVisits] = useState(0);
  const face = useFaceModelChoice();
  const allowance = useSimulationAllowance(true, visits);
  const keep = useKeepToTry();
  const starter = useStartSimulationRun();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/simulate"));

  // Back on this screen (a new face, Neem Plus): the day's count is read again.
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));

  useEffect(() => {
    if (!scanId && !listing) return;
    let cancelled = false;
    (async () => {
      try {
        const loaded = scanId ? await loadScan(api, scanId, widths.thumb) : await createListingScan(api, { requestId: listing!.requestId, slug: listing!.slug, thumb: widths.thumb });
        if (cancelled) return;
        if (!scanId && listing) setListingScanId(listing.slug, loaded.id);
        // Nothing says what it is for: the skin is described, and the match judged from the label.
        if (!loaded.focus) return router.replace({ pathname: flowPath("relevance"), params: { scanId: loaded.id } });
        setScan(loaded);
      } catch (err) {
        if (cancelled) return;
        console.warn("Loading the product to simulate failed:", err);
        setProblem(err instanceof ApiError && (err.code === "not_found" || err.code === "not_simulatable") ? "unavailable" : "failed");
      }
    })();
    return () => {
      cancelled = true;
    };
    // By slug and request, not the object: keeping its scan id doesn't start again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, params.scanId, listing?.slug, listing?.requestId, widths.thumb, attempt]);

  // What they said of their skin before is offered as the answer. A bonus: without it, they tap.
  useEffect(() => {
    let cancelled = false;
    latestSkinProfile(api)
      .then((profile) => !cancelled && profile && setSkin(profile.concerns))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api]);

  // Seen before: one tap away, without using today's simulation.
  const slug = listing?.slug ?? null;
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    listSimulations(api, "saved", widths)
      .then((saved) => !cancelled && setSeenId(saved.find((one) => one.listing?.slug === slug && one.status === "completed")?.id ?? null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const focus = scan?.focus ?? null;
  const answers: FocusAnswers = focus ? { ...suggestedAnswers(focus, skin), ...chosen } : {};
  const answered = !!focus && focus.concerns.every(({ concern }) => answers[concern]);
  const nothing = answered && focusProfile(focus, answers).length === 0;
  // One request per set of answers: a second tap is the same simulation, other answers a new one.
  const key = JSON.stringify(answers);
  const asked = `${scan?.id} ${face.selection} ${key}`;
  const requestId = useMemo(() => ({ asked, id: newRequestId() }), [asked]).id;

  const usedUp = allowance?.remaining === 0;
  const free = allowance?.plan !== "plus";
  const start = () => {
    if (!scan || !answered || nothing || !face.save()) return;
    starter.start({ requestId, productScanId: scan.id, answers });
  };

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <StepHeader title={t("seeOnMe.title")} subtitle={t("seeOnMe.subtitle")} onBack={goBack} />

        <View className="mt-5" style={{ paddingHorizontal: STEP_PADDING_X }}>
          {problem === "unavailable" ? (
            <ErrorState
              reason="notFound"
              title={t("relevance.listingGoneTitle")}
              body={t("relevance.listingGone")}
              backLabel={t("market.cart.explore")}
              onBack={() => {
                draft.clearListing();
                router.dismissTo("/explore");
              }}
            />
          ) : problem === "failed" ? (
            <ErrorState
              onRetry={() => {
                setProblem(null);
                setAttempt((n) => n + 1);
              }}
            />
          ) : !scan || !focus ? (
            <FocusSkeleton />
          ) : (
            <>
              <ProductCard photoUri={draft.productPhoto?.uri ?? scan.imageUrl ?? null} product={scan.product} />
              {seenId && (
                <LinkRow
                  title={t("seeOnMe.seen")}
                  body={t("seeOnMe.seenBody")}
                  onPress={() => router.push({ pathname: flowPath("simulation"), params: { simulationId: seenId } })}
                />
              )}

              <SectionTitle>{t("seeOnMe.question")}</SectionTitle>
              <GlassSurface radius={16} className="mt-3 px-4 py-1.5">
                {focus.concerns.map(({ concern }, i) => (
                  <Fragment key={concern}>
                    {i > 0 && <View className="h-px bg-accent/30 dark:bg-glass-edge/60" />}
                    <View className="py-3.5">
                      <Text maxFontSizeMultiplier={1.25} className="mb-2.5 text-left font-sans-semibold text-[16px] text-heading">
                        {t(`skinConcerns.${concern}`)}
                      </Text>
                      <LevelChoice label={t(`skinConcerns.${concern}`)} value={answers[concern]} onChange={(level) => setChosen((current) => ({ ...current, [concern]: level }))} />
                    </View>
                  </Fragment>
                ))}
              </GlassSurface>
              <Text maxFontSizeMultiplier={1.3} accessibilityLiveRegion="polite" className={`mt-2.5 px-1 text-left font-sans text-[13px] leading-[19px] ${nothing ? "text-heading" : "text-foreground-muted"}`}>
                {t(nothing ? "seeOnMe.nothing" : focus.zone === "eyes" ? "seeOnMe.zoneEyes" : "seeOnMe.zoneFace")}
                {!nothing && focus.concerns.every(({ basis }) => basis === "category") ? ` ${t("seeOnMe.guess")}` : ""}
              </Text>

              <SectionTitle>{t(face.savedId ? "seeOnMe.face" : "seeOnMe.pickFace")}</SectionTitle>
              <View className="mt-3">{face.savedId ? <FaceRow choice={face} /> : <FaceModelPicker choice={face} width={viewport.width - STEP_PADDING_X * 2} />}</View>
            </>
          )}
        </View>
      </ScrollView>

      {!problem && (
        <View className="gap-2.5" style={{ paddingHorizontal: STEP_PADDING_X, paddingBottom: insets.bottom + 12, paddingTop: 10 }}>
          {usedUp && scan ? (
            <>
              <View>
                <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[15px] text-heading">
                  {t(free ? "seeOnMe.usedTitle" : "allowance.title")}
                </Text>
                <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-center font-sans text-[13px] text-foreground-muted">
                  {free ? t("seeOnMe.usedBody") : t("seeOnMe.leftToday", { remaining: 0, limit: allowance.limit })}
                </Text>
              </View>
              {slug && (
                <PrimaryButton
                  label={t("seeOnMe.keep")}
                  onPress={() => {
                    keep(slug);
                    goBack();
                  }}
                />
              )}
              {free && (slug ? <SecondaryButton label={t("seeOnMe.more")} onPress={() => router.push("/paywall")} /> : <PrimaryButton label={t("seeOnMe.more")} onPress={() => router.push("/paywall")} />)}
            </>
          ) : (
            <>
              {allowance && (
                <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-medium text-[13px] text-mark">
                  {free ? t("seeOnMe.freeToday") : t("seeOnMe.leftToday", { remaining: allowance.remaining, limit: allowance.limit })}
                </Text>
              )}
              <PrimaryButton label={t("seeOnMe.start")} onPress={start} loading={starter.starting} disabled={!answered || nothing || !face.selection} />
            </>
          )}
        </View>
      )}
      {starter.sheet}
    </View>
  );
}

/** The face the simulation is made on, and Change. Using one's own photo will be a choice here (PLAN.md 7.15). */
function FaceRow({ choice }: { choice: ReturnType<typeof useFaceModelChoice> }) {
  const { t } = useTranslation();
  const model = choice.models.find((one) => one.id === choice.savedId);
  return (
    <GlassSurface radius={16} className="flex-row items-center gap-3.5 p-3">
      <View className="overflow-hidden rounded-[12px] bg-surface-muted" style={FACE}>
        {model && <Image source={remoteImages.faceModel(model.imagePath, FACE.width)} style={{ flex: 1 }} contentFit="cover" cachePolicy="memory-disk" accessible={false} />}
      </View>
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
        {t("seeOnMe.faceBody")}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t("seeOnMe.change")}, ${t("seeOnMe.face")}`} hitSlop={6} onPress={() => router.push("/face-model")} className={`h-10 items-center justify-center rounded-full px-4 active:opacity-70 ${GLASS_LITE}`}>
        <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-medium text-[14px] text-heading">
          {t("seeOnMe.change")}
        </Text>
      </Pressable>
    </GlassSurface>
  );
}

function LinkRow({ title, body, onPress }: { title: string; body: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} onPress={onPress} className="mt-3 active:opacity-70">
      <GlassSurface radius={16} className="flex-row items-center gap-3 px-4 py-3">
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
            {title}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
            {body}
          </Text>
        </View>
        <SymbolView name={{ ios: "chevron.right", android: "chevron_right" }} size={13} tintColor={colors.foregroundMuted} style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }} />
      </GlassSurface>
    </Pressable>
  );
}

/** The product, two questions and the face, in their places. */
function FocusSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("simulationFlow.loading")}>
      <Skeleton height={108} radius={16} />
      <View className="mt-7">
        <Skeleton width="70%" height={18} radius={9} />
      </View>
      <View className="mt-4 gap-5">
        {[0, 1].map((i) => (
          <View key={i} className="gap-2.5">
            <Skeleton width="35%" height={14} radius={7} />
            <Skeleton height={44} radius={12} />
          </View>
        ))}
      </View>
      <View className="mt-8">
        <Skeleton height={100} radius={16} />
      </View>
    </SkeletonGroup>
  );
}
