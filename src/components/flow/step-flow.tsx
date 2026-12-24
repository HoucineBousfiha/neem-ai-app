import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, I18nManager, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { useThemeColors } from "@/theme/colors";
import { EASE_OUT } from "@/theme/motion";

export type FlowStep = { key: string; title: string; subtitle?: string };

/**
 * A step-by-step flow over the whole screen (Open your shop, Add a product): no tab bar, a close or
 * back control, a progress bar with "Step 2 of 4", one step at a time sliding in from the side the
 * seller is heading to (mirrored in Arabic), and the step's action pinned at the bottom.
 * `children` is the current step's content; `footer` its action (usually a PrimaryButton).
 * Android's back button goes one step back, like the chevron.
 */
export function StepFlow({
  steps,
  index,
  onBack,
  onClose,
  trailing,
  footer,
  scroll = true,
  children,
}: {
  steps: FlowStep[];
  index: number;
  /** One step back; called on the first step's control too only when `onClose` is missing. */
  onBack: () => void;
  onClose: () => void;
  /** Optional control at the header's end (e.g. "Save" while editing). */
  trailing?: ReactNode;
  footer: ReactNode;
  /** False when the step holds its own list (e.g. search results). */
  scroll?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const step = steps[index]!;
  const first = index === 0;
  // One step: a plain full-screen page (no progress), left with a back chevron.
  const single = steps.length === 1;

  // Which way the last move went: forward steps come in from the end side, back steps from the start.
  const [move, setMove] = useState({ index, direction: 1 });
  if (move.index !== index) setMove({ index, direction: index > move.index ? 1 : -1 });
  const direction = move.index !== index ? (index > move.index ? 1 : -1) : move.direction;

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (first) onClose();
      else onBack();
      return true;
    });
    return () => sub.remove();
  }, [first, onBack, onClose]);

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      <View className="px-5" style={{ paddingTop: insets.top + 10 }}>
        <View className="h-11 flex-row items-center">
          {single ? (
            <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("flow.back")} size={44} onPress={onClose} directional />
          ) : first ? (
            <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("flow.close")} size={44} onPress={onClose} />
          ) : (
            <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("flow.back")} size={44} onPress={onBack} directional />
          )}
          <Text
            maxFontSizeMultiplier={1.2}
            accessibilityLiveRegion="polite"
            // Letter-spacing breaks Arabic's joined letters: only Latin scripts get it.
            className={`flex-1 text-center font-sans-semibold text-[13px] text-foreground-muted ${I18nManager.isRTL ? "" : "uppercase tracking-[1.2px]"}`}
          >
            {single ? "" : t("flow.stepOf", { step: index + 1, total: steps.length })}
          </Text>
          <View className="min-w-11 items-end">{trailing}</View>
        </View>
        {!single && <Progress count={steps.length} index={index} />}
      </View>

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <StepPage key={step.key} direction={reduceMotion ? 0 : direction}>
          <StepHeading title={step.title} subtitle={step.subtitle} />
          {scroll ? (
            <ScrollView
              className="flex-1"
              contentContainerClassName="px-5"
              contentContainerStyle={{ paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View className="flex-1">{children}</View>
          )}
        </StepPage>

        <View className="px-5 pt-3" style={{ paddingBottom: insets.bottom + 10, backgroundColor: `${colors.canvas}E6` }}>
          <View pointerEvents="none" className="absolute start-0 end-0 top-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
          {footer}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function StepHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View className="px-6 pb-3 pt-6">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[30px] leading-[38px] text-heading">
        {title}
      </Text>
      {subtitle ? (
        <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/** A step arriving: a short slide from its side with a fade, quick enough to never be in the way. */
function StepPage({ direction, children }: { direction: number; children: ReactNode }) {
  const shown = useSharedValue(direction === 0 ? 1 : 0);
  useEffect(() => {
    shown.set(withTiming(1, { duration: 300, easing: EASE_OUT }));
  }, [shown]);
  // Transforms aren't mirrored in RTL: flip the sign so "forward" always means the end side.
  const from = direction * 44 * (I18nManager.isRTL ? -1 : 1);
  const style = useAnimatedStyle(() => ({
    flex: 1,
    opacity: 0.2 + 0.8 * shown.get(),
    transform: [{ translateX: (1 - shown.get()) * from }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** One segment per step: past ones full, the current one filling in, the next ones empty. */
function Progress({ count, index }: { count: number; index: number }) {
  return (
    <View className="mt-3 flex-row gap-1.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <Segment key={i} state={i < index ? "done" : i === index ? "current" : "next"} />
      ))}
    </View>
  );
}

function Segment({ state }: { state: "done" | "current" | "next" }) {
  const colors = useThemeColors();
  const fill = useSharedValue(state === "next" ? 0 : state === "done" ? 1 : 0);
  useEffect(() => {
    fill.set(withTiming(state === "next" ? 0 : 1, { duration: 360, easing: EASE_OUT }));
  }, [fill, state]);
  const style = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%`, height: "100%", borderRadius: 999, backgroundColor: colors.mark }));
  return (
    <View className="h-1 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: colors.searchFieldEdge }}>
      <Animated.View style={style} />
    </View>
  );
}

/** A quiet text action for the header's end (e.g. "Save" while editing). */
export function FlowHeaderAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress} className="active:opacity-60">
      <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-brand">
        {label}
      </Text>
    </Pressable>
  );
}
