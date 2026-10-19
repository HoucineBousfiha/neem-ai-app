import { Image } from "expo-image";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { useSplashDone } from "@/components/splash/animated-splash";
import { BeforeAfterPreview } from "@/components/welcome/before-after-preview";
import { FeatureRow } from "@/components/welcome/feature-row";
import { LanguageMenu } from "@/components/welcome/language-menu";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

export default function Welcome() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  // The content enters as the launch splash lifts (it renders underneath it until then).
  const revealed = useSplashDone();

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
        priority="high"
      />
      {/* Brighter cream at the top and a soft pool behind the feature row, as in the design. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          experimental_backgroundImage: [
            `linear-gradient(to bottom, ${colors.canvasGlow}B3 0%, ${colors.canvasGlow}00 16%)`,
            `radial-gradient(ellipse 70% 16% at 50% 96%, ${colors.canvas}F2 0%, ${colors.canvas}00 100%)`,
          ].join(", "),
        }}
      />

      {revealed && (
        <View className="flex-1" style={{ paddingTop: insets.top + 3, paddingBottom: insets.bottom + 8 }}>
          <Animated.View entering={motion.fadeIn} className="items-center">
            <LanguageMenu />
          </Animated.View>

          <View className="px-8">
            <Animated.View entering={motion.rise(60)} className="mt-5">
              <BrandLockup />
            </Animated.View>

            <Animated.View entering={motion.rise(160, 22)}>
              <Text
                numberOfLines={2}
                adjustsFontSizeToFit
                className="mt-7 font-display text-[38px] leading-[38px] tracking-[-0.4px] text-heading">
                {t("welcome.headline")}
              </Text>
            </Animated.View>
            <Animated.View entering={motion.rise(260)}>
              <Text className="mt-3 max-w-[322px] font-sans text-[16px] leading-[21px] text-foreground">
                {t("welcome.subtitle")}
              </Text>
            </Animated.View>
          </View>

          {/* The face sits under the copy's last line and behind the button, like the design. */}
          <Animated.View entering={motion.rise(340, 28)} className="-mb-[52px] -mt-8 flex-1">
            <BeforeAfterPreview />
          </Animated.View>

          <View className="px-8">
            <Animated.View entering={motion.rise(520)}>
              <PrimaryButton label={t("welcome.getStarted")} onPress={() => router.push("/sign-in")} />
            </Animated.View>
            <View className="mt-5">
              <FeatureRow delay={640} />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
