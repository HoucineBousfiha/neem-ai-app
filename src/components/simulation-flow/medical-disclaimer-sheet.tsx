import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SecondaryButton } from "@/components/simulation-flow/parts";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useThemeColors } from "@/theme/colors";

const POINTS: { key: "illustration" | "notMedical" | "professional"; icon: SymbolViewProps["name"] }[] = [
  { key: "illustration", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "notMedical", icon: { ios: "cross.case", android: "medical_services" } },
  { key: "professional", icon: { ios: "stethoscope", android: "stethoscope" } },
];

/**
 * The one-time "not medical advice" acknowledgement before the first simulation
 * (`useMedicalDisclaimer`). "I understand" records it and goes on with the simulation; "Not now"
 * (or the backdrop, or Android back) closes the sheet and starts nothing. Drawn like the app's other sheets.
 */
export function MedicalDisclaimerSheet({ onAccept, onClose }: { onAccept: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  // Android back closes the sheet, not the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 50 }} accessibilityViewIsModal>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(200)}
        exiting={reduceMotion ? undefined : FadeOut.duration(180)}
        style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
      >
        <Pressable accessibilityRole="button" accessibilityLabel={t("medicalDisclaimer.notNow")} style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
      >
        <View
          className="rounded-[30px] border border-glass-edge/80 px-6 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-5 h-1.5 w-10 self-center rounded-full bg-foreground-subtle/40" />

          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="text-center font-sans-semibold text-[20px] leading-[26px] text-heading"
          >
            {t("medicalDisclaimer.title")}
          </Text>

          <View className="mt-5 gap-4">
            {POINTS.map((point) => (
              <View key={point.key} className="flex-row items-start gap-3.5">
                <View className="h-9 w-9 items-center justify-center rounded-full border border-glass-edge/70 bg-accent/25 dark:border-glass-edge/30 dark:bg-accent/35">
                  <SymbolView name={point.icon} size={16} weight="semibold" tintColor={colors.mark} />
                </View>
                <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[15px] leading-[22px] text-foreground">
                  {t(`medicalDisclaimer.points.${point.key}`)}
                </Text>
              </View>
            ))}
          </View>

          <View className="mt-6 gap-2.5 self-stretch">
            <PrimaryButton label={t("medicalDisclaimer.accept")} onPress={onAccept} />
            <SecondaryButton label={t("medicalDisclaimer.notNow")} onPress={onClose} />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
