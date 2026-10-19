import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, KeyboardAvoidingView, ScrollView, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ConcernChip } from "@/components/free-simulation/concern-chip";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { STEP_PADDING_X, StepHeader } from "@/components/free-simulation/step-header";
import { GlassSurface } from "@/components/glass/glass-surface";
import { SkeletonGroup, SkeletonText } from "@/components/skeleton/skeleton";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useApi } from "@/lib/api";
import { profileInputKey, useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { latestSkinProfile } from "@/lib/simulation-client";
import { type Flow, flowPath } from "@/lib/simulation-flow";
import { SKIN_CONCERNS } from "@/lib/skin-concerns";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * Describe the skin in free text and/or pick concern chips. Continue opens the profile at once and
 * reads the input into a skin profile on the server behind it (the profile step shows the reading;
 * the same input isn't read twice).
 */
export function DescribeSkinScreen({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const { description, setDescription, concerns, toggleConcern, fillInput, profile, readProfile } = useFreeSimulationDraft();
  const [focused, setFocused] = useState(false);
  // "Edit" on a skin profile card (Plus): start from the saved profile, then go back there.
  const { purpose, returnTo } = useLocalSearchParams<{ purpose?: string; returnTo?: string }>();
  const editing = flow === "plus" && purpose === "edit";
  const savedInput = useRef<string | null>(null);
  // The saved description on its way: a skeleton in the field, and the field and chips wait for it
  // (so nothing typed or picked meanwhile is overwritten when it arrives).
  const [loadingSaved, setLoadingSaved] = useState(editing);
  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    latestSkinProfile(api)
      .then((saved) => {
        if (cancelled || !saved) return;
        savedInput.current = profileInputKey(saved.description, new Set(saved.selectedConcerns));
        fillInput(saved.description, saved.selectedConcerns);
      })
      .catch((err) => console.warn("Loading the saved skin profile failed:", err))
      .finally(() => !cancelled && setLoadingSaved(false));
    return () => {
      cancelled = true;
    };
    // Once, when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);
  const canContinue = !loadingSaved && (description.trim().length > 0 || concerns.size > 0);

  // Opened from a link or after a reload there is no history: go to the flow's start instead.
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(flow === "free" ? "/free-simulation" : "/home"));

  const next = () => {
    Keyboard.dismiss();
    const inputKey = profileInputKey(description, concerns);
    // Editing without a change: nothing to read again, back to where the edit started.
    if (editing && inputKey === savedInput.current) {
      router.dismissTo(returnTo === "/scan-product" ? "/scan-product" : "/face-model");
      return;
    }
    const params = editing ? { purpose: "edit", returnTo: returnTo ?? "" } : {};
    if (profile?.inputKey === inputKey) {
      router.push({ pathname: flowPath(flow, "profile"), params: { ...params, profileId: profile.id } });
      return;
    }
    readProfile();
    router.push({ pathname: flowPath(flow, "profile"), params });
  };

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            paddingTop: insets.top + 4,
            paddingBottom: 24,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <StepHeader title={t("describeSkin.title")} subtitle={t("describeSkin.subtitle")} onBack={flow === "plus" ? goBack : undefined} />

          <View style={{ paddingHorizontal: STEP_PADDING_X }}>
            <Animated.View entering={motion.rise(200, 20)}>
              <GlassSurface radius={20} className="mt-6 h-[150px]">
                {/* Forest ring while typing, drawn over the glass rim. */}
                {focused && (
                  <View
                    pointerEvents="none"
                    className="absolute inset-0 rounded-[20px] border-[1.5px] border-brand dark:border-mark"
                  />
                )}
                {loadingSaved && (
                  <SkeletonGroup label={t("simulationFlow.loading")} className="absolute inset-x-4 top-[22px]">
                    <SkeletonText lines={3} lineHeight={13} gap={11} lastWidth="45%" />
                  </SkeletonGroup>
                )}
                <TextInput
                  editable={!loadingSaved}
                  style={{ opacity: loadingSaved ? 0 : 1 }}
                  accessibilityLabel={t("describeSkin.inputLabel")}
                  value={description}
                  onChangeText={setDescription}
                  placeholder={t("describeSkin.placeholder")}
                  placeholderTextColor={colors.foregroundMuted}
                  multiline
                  maxLength={1000}
                  // One paragraph is enough: Return closes the keyboard instead of adding lines.
                  returnKeyType="done"
                  submitBehavior="blurAndSubmit"
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  selectionColor={colors.mark}
                  cursorColor={colors.mark}
                  textAlignVertical="top"
                  maxFontSizeMultiplier={1.3}
                  className="flex-1 pb-10 pe-4 ps-4 pt-4 text-left font-sans text-[16px] leading-[24px] text-foreground"
                />
                {/* Dictation is coming; the mic shows where it will live. */}
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  className="absolute bottom-3 end-3 h-9 w-9 items-center justify-center"
                >
                  <SymbolView name={{ ios: "mic.fill", android: "mic" }} size={24} tintColor={colors.heading} />
                </View>
              </GlassSurface>
            </Animated.View>

            <Animated.View entering={motion.rise(280)}>
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.3}
                className="mt-7 text-left font-sans-semibold text-[21px] leading-[28px] text-heading"
              >
                {t("describeSkin.commonConcerns")}
              </Text>
            </Animated.View>

            <View
              pointerEvents={loadingSaved ? "none" : "auto"}
              className="mt-4 flex-row flex-wrap gap-x-2 gap-y-[11px]"
              style={{ opacity: loadingSaved ? 0.55 : 1 }}
            >
              {SKIN_CONCERNS.map((concern, i) => (
                <Animated.View key={concern} entering={motion.stagger(i, 340, 40)} className="max-w-full grow">
                  <ConcernChip
                    label={t(`describeSkin.concerns.${concern}`)}
                    selected={concerns.has(concern)}
                    onPress={() => toggleConcern(concern)}
                  />
                </Animated.View>
              ))}
            </View>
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
            label={t("describeSkin.continue")}
            onPress={next}
            disabled={!canContinue}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
