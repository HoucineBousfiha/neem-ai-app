import { router, useLocalSearchParams } from "expo-router";
import { Fragment, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextLink } from "@/components/auth/form-bits";
import { ConcernRow } from "@/components/free-simulation/concern-row";
import { FaceFrame } from "@/components/free-simulation/face-frame";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { SeveritySheet } from "@/components/free-simulation/severity-sheet";
import {
  STEP_PADDING_X,
  StepHeader,
} from "@/components/free-simulation/step-header";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ReportLink } from "@/components/simulation-flow/parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { openAiReport } from "@/lib/ai-report";
import { ErrorState } from "@/components/states/error-state";
import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { useFaceModels } from "@/lib/face-models";
import { profileInputKey, useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import {
  confirmSkinProfileSoon,
  editSkinProfile,
  useSkinProfile,
} from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import type { ProfileConcern, ProfileEdit } from "@/lib/skin-profile";
import { useMotion } from "@/theme/motion";

import { alertFlowError, flowErrorMessage } from "./flow-errors";

/**
 * The skin profile read from the description, shown on the chosen face (the whole portrait, with
 * the user's skin applied once it's ready). In the Plus flow, tapping a concern changes its
 * severity or removes it; the free simulation shows the profile as read (each change would pay
 * for a new face) and goes one way. "Scan a product" confirms the profile, and simulations start
 * from it. Opened straight from the describe step, it shows the description being read (a scan
 * over the face, placeholder rows), and what went wrong if reading failed.
 */
export function SkinProfileScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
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

  // Opened from a link or after a reload there is no history: go to the previous step instead.
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(flowPath(flow, "describe"));

  const faceModelId =
    account.status === "ready" ? account.account.faceModelId : null;
  const face =
    faces.status === "ready"
      ? faces.models.find((m) => m.id === faceModelId)
      : undefined;
  const faceWidth = viewport.width - STEP_PADDING_X * 2;
  // Only Plus can change the profile; the free simulation shows it as read.
  const editable = flow === "plus";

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

  // Back to the description (the free flow too: nothing was read from it yet).
  const editDescription = () => (router.canGoBack() ? router.back() : router.replace(flowPath(flow, "describe")));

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

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: insets.top + 4,
          paddingBottom: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <StepHeader
          title={t("skinProfile.title")}
          subtitle={t("skinProfile.subtitle")}
          onBack={editable ? goBack : undefined}
        />

        <View style={{ paddingHorizontal: STEP_PADDING_X }}>
          <Animated.View entering={motion.rise(180, 24)} className="mt-4">
            <FaceFrame
              imagePath={face?.imagePath}
              face={profile?.face}
              reading={reading?.status === "reading"}
              width={faceWidth}
              label={t("skinProfile.faceLabel")}
            />
          </Animated.View>

          <Animated.View entering={motion.rise(280)} className="mt-5 flex-row items-center justify-between">
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.3}
              className="text-left font-sans-semibold text-[21px] leading-[28px] text-heading"
            >
              {t("skinProfile.skinConcerns")}
            </Text>
            {/* Edit goes back to the description; each row below adjusts one concern. */}
            {editable && (
              <Pressable
                accessibilityRole="button"
                accessibilityHint={t("skinProfile.editHint")}
                hitSlop={8}
                onPress={goBack}
              >
                {({ pressed }) => (
                  <View
                    className={`h-9 items-center justify-center rounded-full px-4 ${GLASS_LITE}`}
                    style={{ opacity: pressed ? 0.7 : 1 }}
                  >
                    <Text
                      maxFontSizeMultiplier={1.3}
                      className="font-sans-medium text-[15px] text-heading"
                    >
                      {t("skinProfile.edit")}
                    </Text>
                  </View>
                )}
              </Pressable>
            )}
          </Animated.View>

          <Animated.View entering={motion.rise(340, 20)} layout={motion.layout}>
            <GlassSurface
              radius={22}
              className="mt-3 py-1.5"
              style={{ opacity: busy ? 0.7 : 1 }}
            >
              {profile ? (
                profile.concerns.map((item, i) => (
                  <Fragment key={item.concern}>
                    {i > 0 && (
                      <View className="mx-4 h-px bg-accent/30 dark:bg-glass-edge/60" />
                    )}
                    {!editable ? (
                      <ConcernRow item={item} index={i} />
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityHint={t("skinProfile.editConcernHint")}
                        disabled={busy || profile.locked}
                        onPress={() => chooseSeverity(item)}
                      >
                        {({ pressed }) => (
                          <View style={{ opacity: pressed ? 0.6 : 1 }}>
                            <ConcernRow item={item} index={i} />
                          </View>
                        )}
                      </Pressable>
                    )}
                  </Fragment>
                ))
              ) : reading?.status === "failed" ? (
                // Reading the description failed: try again, or (when nothing was found) change it.
                <View accessibilityLiveRegion="polite" className="items-center gap-3 px-6 py-8">
                  <Text className="text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
                    {t(flowErrorMessage(reading.error))}
                  </Text>
                  <View className="flex-row flex-wrap items-center justify-center gap-x-6 gap-y-2">
                    {!isNoConcerns(reading.error) && <TextLink label={t("chooseModel.retry")} onPress={draft.readProfile} />}
                    <TextLink label={t("skinProfile.editDescription")} onPress={editDescription} />
                  </View>
                </View>
              ) : error ? (
                // Inside the profile's glass card already: the bare state, no glass on glass.
                <ErrorState bare onRetry={reload} />
              ) : (
                // Placeholder rows while the description is read or the profile loads.
                <PlaceholderRows />
              )}
            </GlassSurface>
          </Animated.View>

          <Text
            maxFontSizeMultiplier={1.3}
            className="mt-3 text-left font-sans text-[12px] leading-[17px] text-foreground-muted"
          >
            {t("skinProfile.notDiagnosis")}
          </Text>
          {/* The concerns and the face are made by AI: they can be reported from here. */}
          {profile && <ReportLink label={t("skinProfile.reportProblem")} onPress={() => openAiReport({ about: "profile", id: profile.id })} />}
        </View>
      </ScrollView>

      <View
        style={{
          paddingHorizontal: STEP_PADDING_X,
          paddingBottom: insets.bottom + 12,
          paddingTop: 8,
        }}
      >
        <PrimaryButton
          label={t(editingSaved ? "skinProfile.saveProfile" : "skinProfile.scanProduct")}
          icon={editingSaved ? { ios: "checkmark", android: "check" } : { ios: "viewfinder", android: "crop_free" }}
          onPress={scanProduct}
          disabled={!profile || busy}
        />
      </View>

      {editing && profile && (
        <SeveritySheet
          concern={editing.concern}
          severity={editing.severity}
          canRemove={profile.concerns.length > 1}
          onClose={() => setEditing(null)}
          onSelect={(severity) => {
            setEditing(null);
            if (severity !== editing.severity)
              void applyEdit({ concern: editing.concern, severity });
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

/** Four placeholder concern rows, breathing softly while the profile is on its way. */
function PlaceholderRows() {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    pulse.set(withRepeat(withTiming(0.45, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: pulse.get() }));

  return (
    <Animated.View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 4 }, (_, i) => (
        <View key={i} className="flex-row items-center gap-3 px-4 py-[14px]">
          <View className="h-[14px] w-[14px] rounded-full bg-surface-muted" />
          <View className="flex-1 gap-2">
            <View className="h-[12px] rounded-full bg-surface-muted" style={{ width: `${[52, 38, 46, 30][i]}%` }} />
            <View className="h-[4px] rounded-full bg-surface-muted" />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}
