import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import type { SkinConcern } from "@/lib/skin-concerns";
import { type Severity, SEVERITIES } from "@/lib/skin-profile";
import { useThemeColors } from "@/theme/colors";

const DOT = { mild: "bg-severity-mild", moderate: "bg-severity-moderate", high: "bg-severity-high" } as const;

/**
 * Bottom sheet to adjust one concern of the skin profile: how visible it is (mild, moderate, high,
 * each with a one-line description), or remove it. Choosing applies at once and closes the sheet.
 * Drawn in place over the screen like the reminder sheet, so it shares the app's look and motion.
 */
export function SeveritySheet({
  concern,
  severity,
  canRemove,
  onSelect,
  onRemove,
  onClose,
}: {
  concern: SkinConcern;
  severity: Severity;
  /** The last concern can't be removed: a profile needs at least one. */
  canRemove: boolean;
  onSelect: (severity: Severity) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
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
        <Pressable accessibilityRole="button" accessibilityLabel={t("simulation.cancel")} style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
      >
        <View
          className="rounded-[30px] border border-glass-edge/80 px-5 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-foreground-subtle/40" />

          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[20px] leading-[26px] text-heading">
            {t(`skinConcerns.${concern}`)}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
            {t("skinProfile.editConcernHint")}
          </Text>

          <View accessibilityRole="radiogroup" className="mt-4 gap-2.5">
            {SEVERITIES.map((option) => {
              const selected = option === severity;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={`${t(`skinProfile.severity.${option}`)}. ${t(`skinProfile.severityHint.${option}`)}`}
                  onPress={() => onSelect(option)}
                >
                  {({ pressed }) => (
                    <View
                      className={`min-h-[62px] flex-row items-center gap-3.5 rounded-[18px] px-4 py-3 ${
                        selected ? "border-[1.5px] border-brand bg-highlight/60 dark:border-mark dark:bg-highlight" : GLASS_LITE
                      }`}
                      style={{ opacity: pressed ? 0.75 : 1 }}
                    >
                      <View className={`h-[14px] w-[14px] rounded-full ${DOT[option]}`} />
                      <View className="flex-1">
                        <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[16px] text-heading">
                          {t(`skinProfile.severity.${option}`)}
                        </Text>
                        <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
                          {t(`skinProfile.severityHint.${option}`)}
                        </Text>
                      </View>
                      {selected && <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={22} tintColor={colors.mark} />}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {canRemove && (
            <Pressable accessibilityRole="button" onPress={onRemove} className="mt-4 self-center" hitSlop={8}>
              {({ pressed }) => (
                <View className="flex-row items-center gap-2 px-4 py-2" style={{ opacity: pressed ? 0.6 : 1 }}>
                  <SymbolView name={{ ios: "trash", android: "delete" }} size={15} tintColor={colors.danger} />
                  <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[15px]" style={{ color: colors.danger }}>
                    {t("skinProfile.removeConcern")}
                  </Text>
                </View>
              )}
            </Pressable>
          )}
        </View>
      </Animated.View>
    </View>
  );
}
