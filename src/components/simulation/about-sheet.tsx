import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/welcome/primary-button";
import { useThemeColors } from "@/theme/colors";

/**
 * "About this simulation", from the info button on the simulation: what the preview is based on
 * and that it isn't medical advice, and (once the simulation exists) a way to report a problem with
 * it. Drawn like the app's other sheets; tapping outside closes it.
 */
export function AboutSheet({ onClose, onReport }: { onClose: () => void; onReport?: () => void }) {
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
        <Pressable accessibilityRole="button" accessibilityLabel={t("simulation.ok")} style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
      >
        <View
          className="items-center rounded-[30px] border border-glass-edge/80 px-6 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-5 h-1.5 w-10 rounded-full bg-foreground-subtle/40" />

          <View className="h-12 w-12 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={22} tintColor={colors.mark} />
          </View>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-4 text-center font-display text-[24px] leading-[30px] text-heading"
          >
            {t("simulation.about")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("simulation.aboutBody")}
          </Text>

          <View className="mt-6 self-stretch">
            <PrimaryButton label={t("simulation.ok")} onPress={onClose} />
          </View>
          {onReport && (
            <Pressable accessibilityRole="button" onPress={onReport} hitSlop={6} className="mt-2 h-11 flex-row items-center justify-center gap-2">
              {({ pressed }) => (
                <>
                  <SymbolView name={{ ios: "flag", android: "flag" }} size={14} tintColor={colors.foregroundMuted} style={{ opacity: pressed ? 0.5 : 1 }} />
                  <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[14px] text-foreground-muted" style={{ opacity: pressed ? 0.5 : 1 }}>
                    {t("simulation.reportProblem")}
                  </Text>
                </>
              )}
            </Pressable>
          )}
        </View>
      </Animated.View>
    </View>
  );
}
