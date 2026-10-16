import { router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PaywallFrame, useClosePaywall } from "@/components/paywall/paywall-frame";
import { NeemPlusLockup } from "@/components/brand/neem-plus-lockup";
import { FaceThumb } from "@/components/simulation/face-thumb";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

const FEATURES: { key: "unlimited" | "timeline" | "compare" | "history" | "insights"; icon: SymbolViewProps["name"] }[] = [
  { key: "unlimited", icon: { ios: "sparkles", android: "auto_awesome" } },
  { key: "timeline", icon: { ios: "calendar", android: "calendar_month" } },
  { key: "compare", icon: { ios: "rectangle.split.2x1", android: "compare" } },
  { key: "history", icon: { ios: "clock.arrow.circlepath", android: "history" } },
  { key: "insights", icon: { ios: "leaf", android: "eco" } },
];

/** Paywall, step 1: what Neem Plus includes. Continue leads to the plans. */
export default function PaywallFeatures() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const close = useClosePaywall();

  return (
    <PaywallFrame
      footer={
        <>
          <PrimaryButton label={t("paywall.continue")} onPress={() => router.push("/paywall/plans")} />
          <Pressable accessibilityRole="button" onPress={close} className="mt-1 h-11 items-center justify-center">
            {({ pressed }) => (
              <Text
                maxFontSizeMultiplier={1.3}
                className="font-sans-medium text-[15px] text-foreground-muted"
                style={{ opacity: pressed ? 0.5 : 1 }}
              >
                {t("paywall.later")}
              </Text>
            )}
          </Pressable>
        </>
      }
    >
      {/* Hero: the promise in one picture, today's skin and the simulated day 90. */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t("paywall.heroLabel")}
        className="mt-3 flex-row items-center justify-center gap-3"
      >
        <FaceThumb frame={0} size={96} radius={26} />
        <View className={`h-9 w-9 items-center justify-center rounded-full ${GLASS_LITE}`}>
          <SymbolView
            name={{ ios: "arrow.right", android: "arrow_forward" }}
            size={15}
            weight="semibold"
            tintColor={colors.mark}
            style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
          />
        </View>
        <FaceThumb frame={LAST_FRAME} size={96} radius={26} />
      </View>

      <View className="mt-6 items-center">
        <NeemPlusLockup />
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          className="mt-3 text-center font-display text-[30px] leading-[37px] text-heading"
        >
          {t("paywall.title")}
        </Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-2 px-2 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
          {t("paywall.subtitle")}
        </Text>
      </View>

      <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(120).duration(450)}>
        <GlassSurface radius={26} className="mt-7 gap-[18px] px-5 py-5">
          {FEATURES.map((feature) => (
            <View key={feature.key} className="flex-row items-start gap-3.5">
              <View className="h-10 w-10 items-center justify-center rounded-[13px] bg-accent/25 dark:bg-accent/40">
                <SymbolView name={feature.icon} size={18} tintColor={colors.mark} />
              </View>
              <View className="flex-1">
                <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[16px] text-heading">
                  {t(`paywall.features.${feature.key}.title`)}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.3}
                  className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted"
                >
                  {t(`paywall.features.${feature.key}.body`)}
                </Text>
              </View>
            </View>
          ))}
        </GlassSurface>
      </Animated.View>
    </PaywallFrame>
  );
}
