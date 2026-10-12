import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ConcernChip } from "@/components/free-simulation/concern-chip";
import { GlassSurface } from "@/components/glass/glass-surface";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import {
  STEP_PADDING_X,
  StepHeader,
} from "@/components/free-simulation/step-header";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { SKIN_CONCERNS } from "@/lib/skin-concerns";
import { useThemeColors } from "@/theme/colors";

// Opened from a link or after a reload there is no history: go to step 1 instead.
const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/free-simulation");

/**
 * Free simulation, step 2: describe the skin in free text and/or pick concern chips.
 * The draft is kept in the flow; parsing it into a skin profile comes with the next step.
 */
export default function DescribeSkin() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  const { description, setDescription, concerns, toggleConcern } =
    useFreeSimulationDraft();
  const [focused, setFocused] = useState(false);
  const canContinue = description.trim().length > 0 || concerns.size > 0;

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
          <StepHeader
            title={t("describeSkin.title")}
            subtitle={t("describeSkin.subtitle")}
            onBack={goBack}
          />

          <View style={{ paddingHorizontal: STEP_PADDING_X }}>
            <GlassSurface radius={20} className="mt-6 h-[150px]">
              {/* Forest ring while typing, drawn over the glass rim. */}
              {focused && (
                <View
                  pointerEvents="none"
                  className="absolute inset-0 rounded-[20px] border-[1.5px] border-brand dark:border-mark"
                />
              )}
              <TextInput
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
                <SymbolView
                  name={{ ios: "mic.fill", android: "mic" }}
                  size={24}
                  tintColor={colors.heading}
                />
              </View>
            </GlassSurface>

            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.3}
              className="mt-7 text-left font-sans-semibold text-[21px] leading-[28px] text-heading"
            >
              {t("describeSkin.commonConcerns")}
            </Text>

            <View className="mt-4 flex-row flex-wrap gap-x-2 gap-y-[11px]">
              {SKIN_CONCERNS.map((concern) => (
                <ConcernChip
                  key={concern}
                  label={t(`describeSkin.concerns.${concern}`)}
                  selected={concerns.has(concern)}
                  onPress={() => toggleConcern(concern)}
                />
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
            onPress={() => router.push("/free-simulation/skin-profile")}
            disabled={!canContinue}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
