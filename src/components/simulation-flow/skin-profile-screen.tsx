import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextLink } from "@/components/auth/form-bits";
import { NeemMark } from "@/components/brand/neem-mark";
import { ConcernRow } from "@/components/free-simulation/concern-row";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { SeveritySheet } from "@/components/free-simulation/severity-sheet";
import { STEP_PADDING_X } from "@/components/free-simulation/step-header";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { ProfileButton } from "@/components/profile/profile-button";
import { ReportLink } from "@/components/simulation-flow/parts";
import { type HeroPhase, ProfileHero } from "@/components/skin-profile/profile-hero";
import { Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { openAiReport } from "@/lib/ai-report";
import { useApi } from "@/lib/api";
import { useFaceModels } from "@/lib/face-models";
import { profileInputKey, useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { confirmSkinProfileSoon, editSkinProfile, useSkinProfile } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import type { ProfileConcern, ProfileEdit } from "@/lib/skin-profile";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

import { alertFlowError, flowErrorMessage, flowErrorText, isTryLater } from "./flow-errors";

// The face never gets shorter than this: with many concerns, the list scrolls inside the panel instead.
const MIN_HERO = 300;
const TOP_BAR = 44;
// Room between the face card and the panel below it.
const CARD_GAP = 14;

/**
 * The skin profile read from the description, on one screen with nothing to scroll: the chosen face
 * at the top in a photo card, where the AI is shown at work (a faint line over the face, a small note
 * with the step under way) until the user's skin is on it; then a panel with the skin concerns (a shimmering
 * skeleton in their shape until they arrive) and "Scan a product". In the Plus flow, tapping a concern
 * changes its severity or removes it; the free simulation shows the profile as read (each change would
 * pay for a new face) and goes one way. "Scan a product" confirms the profile, and simulations start
 * from it. If reading the description failed, the panel says what went wrong.
 */
export function SkinProfileScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const api = useApi();
  const { state: account } = useAccount();
  const { state: faces } = useFaceModels();
  const draft = useFreeSimulationDraft();
  const params = useLocalSearchParams<{ profileId?: string; purpose?: string; returnTo?: string }>();
  // Opened from "Edit" on a skin profile card: saving goes back there instead of on to a scan.
  const editingSaved = flow === "plus" && params.purpose === "edit";
  // Without a profile in the link: the one read from the current description, once it exists.
  const currentInput = profileInputKey(draft.description, draft.concerns);
  const profileId = params.profileId ?? (draft.profile?.inputKey === currentInput ? draft.profile.id : undefined);
  const reading = params.profileId ? null : draft.reading;
  const { profile, error, reload, replace } = useSkinProfile(profileId);
  const [busy, setBusy] = useState(false);
  const [heroHeight, setHeroHeight] = useState(0);
  const cardTop = insets.top + TOP_BAR + 14;

  // Opened from a link or after a reload there is no history: go to the previous step instead.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(flowPath(flow, "describe")));

  const faceModelId = account.status === "ready" ? account.account.faceModelId : null;
  const face = faces.status === "ready" ? faces.models.find((m) => m.id === faceModelId) : undefined;
  // Only Plus can change the profile; the free simulation shows it as read.
  const editable = flow === "plus";

  const failed = !profile && (reading?.status === "failed" || !!error);
  const phase: HeroPhase = failed
    ? "quiet"
    : reading?.status === "reading" || !profile
      ? "reading"
      : profile.face?.status === "pending"
        ? "applying"
        : "ready";

  const applyEdit = async (edit: ProfileEdit) => {
    if (!profile) return;
    setBusy(true);
    try {
      replace(await editSkinProfile(api, profile.id, edit));
    } catch (err) {
      alertFlowError(t, err, "edit-profile");
    } finally {
      setBusy(false);
    }
  };

  // The concern being adjusted in the severity sheet.
  const [editing, setEditing] = useState<ProfileConcern | null>(null);
  const chooseSeverity = (item: ProfileConcern) => {
    if (profile && !busy) setEditing(item);
  };

  // Moves on at once; the confirmation reaches the server behind it (the simulation waits for it).
  const scanProduct = () => {
    if (!profile) return;
    confirmSkinProfileSoon(api, profile.id);
    if (editingSaved) {
      // The new profile is now the one simulations start from; the face model is unchanged.
      router.dismissTo(params.returnTo === "/scan-product" ? "/scan-product" : "/face-model");
      return;
    }
    // Simulating a marketplace product: no photo to take, straight to how it suits this skin.
    if (draft.listing) {
      router.push({ pathname: flowPath(flow, "relevance"), params: { profileId: profile.id } });
      return;
    }
    // A photo is already waiting (a scan from the Scan tab): analyze it straight away.
    if (flow === "plus" && draft.productPhoto) {
      router.push({ pathname: flowPath(flow, "analysis"), params: { profileId: profile.id } });
    } else if (flow === "plus") {
      router.push("/scan-product");
    } else {
      router.push({ pathname: flowPath(flow, "scan"), params: { profileId: profile.id } });
    }
  };

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />

      {/* The face card, filling what the panel leaves (never less than MIN_HERO). */}
      <View className="flex-1" style={{ minHeight: MIN_HERO }} onLayout={(e) => setHeroHeight(Math.round(e.nativeEvent.layout.height))}>
        {heroHeight > cardTop + CARD_GAP && (
          <Animated.View entering={motion.rise(120, 16)} style={{ marginTop: cardTop, marginHorizontal: STEP_PADDING_X }}>
            <ProfileHero
              imagePath={face?.imagePath}
              framing={face?.framing ?? null}
              face={profile?.face}
              phase={phase}
              width={viewport.width - STEP_PADDING_X * 2}
              height={heroHeight - cardTop - CARD_GAP}
              label={t("skinProfile.faceLabel")}
            />
          </Animated.View>
        )}
      </View>

      {/* The panel: skin concerns, the note and the way on. Solid, like the app's sheets. */}
      <Animated.View
        entering={motion.rise(260, 24)}
        className="rounded-t-[30px] border-x border-t border-glass-edge/80 dark:border-glass-edge/15"
        style={{
          flexShrink: 1,
          backgroundColor: colors.glassSolid,
          boxShadow: [{ offsetX: 0, offsetY: -8, blurRadius: 30, spreadDistance: -10, color: colors.glassShadow }],
          paddingBottom: insets.bottom + 12,
        }}
      >
        <View className="flex-row items-end justify-between pb-1 pt-5" style={{ paddingHorizontal: STEP_PADDING_X }}>
          <View className="shrink">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[11px] uppercase tracking-[0.8px] text-foreground-muted">
              {t("skinProfile.title")}
            </Text>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-display text-[24px] leading-[30px] text-heading">
              {t("skinProfile.skinConcerns")}
            </Text>
          </View>
          {/* Edit goes back to the description; each row below adjusts one concern. */}
          {editable && (
            <Pressable accessibilityRole="button" accessibilityHint={t("skinProfile.editHint")} hitSlop={8} onPress={goBack}>
              {({ pressed }) => (
                <View className={`h-9 items-center justify-center rounded-full px-4 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
                  <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[15px] text-heading">
                    {t("skinProfile.edit")}
                  </Text>
                </View>
              )}
            </Pressable>
          )}
        </View>

        {/* Only with many concerns on a small phone does this list scroll; the screen itself never does. */}
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: STEP_PADDING_X - 16 }} showsVerticalScrollIndicator={false} bounces={false}>
          <View style={{ opacity: busy ? 0.7 : 1 }}>
            {profile ? (
              profile.concerns.map((item, i) => (
                <Animated.View key={item.concern} entering={motion.reduce ? undefined : FadeIn.duration(260).delay(i * 70)}>
                  {i > 0 && <View className="mx-4 h-px bg-accent/30 dark:bg-glass-edge/40" />}
                  {!editable ? (
                    <ConcernRow item={item} index={i} icon />
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityHint={t("skinProfile.editConcernHint")}
                      disabled={busy || profile.locked}
                      onPress={() => chooseSeverity(item)}
                    >
                      {({ pressed }) => (
                        <View style={{ opacity: pressed ? 0.6 : 1 }}>
                          <ConcernRow item={item} index={i} icon />
                        </View>
                      )}
                    </Pressable>
                  )}
                </Animated.View>
              ))
            ) : reading?.status === "failed" ? (
              // Reading the description failed: try again, or (when nothing was found) change it.
              <GlassSurface radius={22} elevated={false} className="mx-4 my-3">
                <View accessibilityLiveRegion="polite" className="items-center gap-3 px-6 py-6">
                  <Text className="text-center font-sans text-[15px] leading-[22px] text-foreground-muted">{flowErrorText(t, reading.error)}</Text>
                  <View className="flex-row flex-wrap items-center justify-center gap-x-6 gap-y-2">
                    {!isNoConcerns(reading.error) && !isTryLater(reading.error) && <TextLink label={t("chooseModel.retry")} onPress={draft.readProfile} />}
                    <TextLink label={t("skinProfile.editDescription")} onPress={goBack} />
                  </View>
                </View>
              </GlassSurface>
            ) : error ? (
              <View className="px-4 py-3">
                <ErrorState bare onRetry={reload} />
              </View>
            ) : (
              <ConcernsSkeleton />
            )}
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: STEP_PADDING_X }}>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[11.5px] leading-[16px] text-foreground-muted">
            {t("skinProfile.notDiagnosis")}
          </Text>
          <View className="mt-3">
            <PrimaryButton
              label={t(editingSaved ? "skinProfile.saveProfile" : "skinProfile.scanProduct")}
              icon={editingSaved ? { ios: "checkmark", android: "check" } : { ios: "viewfinder", android: "crop_free" }}
              onPress={scanProduct}
              disabled={!profile || busy}
            />
          </View>
          {/* The concerns and the face are made by AI: they can be reported from here. */}
          {profile && (
            <View className="-mb-2 -mt-1">
              <ReportLink label={t("skinProfile.reportProblem")} onPress={() => openAiReport({ about: "profile", id: profile.id })} />
            </View>
          )}
        </View>
      </Animated.View>

      {/* Floating over the face: back (Plus), the Neem mark, the profile avatar. */}
      <View
        pointerEvents="box-none"
        className="absolute inset-x-0 flex-row items-center justify-between"
        style={{ top: insets.top + 4, height: TOP_BAR, paddingHorizontal: STEP_PADDING_X - 4 }}
      >
        {editable ? (
          <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("freeSimulation.back")} onPress={goBack} directional />
        ) : (
          <View style={{ width: 40 }} />
        )}
        <GlassSurface radius={22} className="h-11 w-11 items-center justify-center">
          <NeemMark size={26} />
        </GlassSurface>
        <ProfileButton />
      </View>

      {editing && profile && (
        <SeveritySheet
          concern={editing.concern}
          severity={editing.severity}
          canRemove={profile.concerns.length > 1}
          onClose={() => setEditing(null)}
          onSelect={(severity) => {
            setEditing(null);
            if (severity !== editing.severity) void applyEdit({ concern: editing.concern, severity });
          }}
          onRemove={() => {
            setEditing(null);
            void applyEdit({ concern: editing.concern, remove: true });
          }}
        />
      )}
    </View>
  );
}

const isNoConcerns = (err: unknown) => flowErrorMessage(err) === "simulationFlow.errors.noConcerns";

/** Four concern rows on their way, in their own shape (icon disc, name and score, bar), with one shared sweep of light. */
function ConcernsSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("simulationFlow.loading")}>
      {[58, 42, 50, 36].map((width, i) => (
        <View key={i}>
          {i > 0 && <View className="mx-4 h-px bg-accent/30 dark:bg-glass-edge/40" />}
          <View className="flex-row items-center gap-3 px-4 py-[10px]">
            <Skeleton width={36} height={36} radius={18} />
            <View className="flex-1 gap-2.5">
              <View className="flex-row items-center justify-between">
                <Skeleton width={`${width}%`} height={13} radius={7} />
                <Skeleton width={64} height={11} radius={6} />
              </View>
              <Skeleton height={4} radius={2} />
            </View>
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}
