import { Image } from "@/components/app-image";
import { router } from "expo-router";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextLink } from "@/components/auth/form-bits";
import { BrandLockup } from "@/components/brand/brand-lockup";
import { DemoButton } from "@/components/demo/demo-button";
import { useSplashDone } from "@/components/splash/animated-splash";
import { BeforeAfterPreview } from "@/components/welcome/before-after-preview";
import { FeatureRow } from "@/components/welcome/feature-row";
import { LanguageMenu } from "@/components/welcome/language-menu";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { WelcomeHint } from "@/components/welcome/welcome-hint";
import { remoteImages } from "@/lib/remote-images";
import { markStarted } from "@/lib/started";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * The first launch's welcome (PLAN.md 7.2): pick a language, then Start exploring opens the
 * marketplace as a guest; every later launch opens there directly. Members can sign in from here.
 */
export default function Welcome() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  // The content enters as the launch splash lifts (it renders underneath it until then).
  const revealed = useSplashDone();
  // Where the first-launch hint points: the language pill, then the demo button.
  const languageRef = useRef<View>(null);
  const demoRef = useRef<View>(null);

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
            <View ref={languageRef} collapsable={false}>
              <LanguageMenu />
            </View>
          </Animated.View>

          {/* Above the face, which reaches up under the copy: the demo button must win its taps. Only the
              button takes touches here; the text lets them through to the face's drag. */}
          <View className="px-8" style={{ zIndex: 1 }} pointerEvents="box-none">
            <Animated.View entering={motion.rise(60)} className="mt-5" pointerEvents="none">
              <BrandLockup />
            </Animated.View>

            <Animated.View entering={motion.rise(160, 22)} pointerEvents="none">
              <Text
                numberOfLines={2}
                adjustsFontSizeToFit
                className="text-left mt-7 font-display text-[38px] leading-[38px] tracking-[-0.4px] text-heading">
                {t("welcome.headline")}
              </Text>
            </Animated.View>
            <Animated.View entering={motion.rise(260)} pointerEvents="none">
              <Text className="text-left mt-3 max-w-[322px] font-sans text-[16px] leading-[21px] text-foreground">
                {t("welcome.subtitle")}
              </Text>
            </Animated.View>
            {/* A quiet way to see the app before signing up: the animated tour, under the pitch. */}
            <Animated.View entering={motion.rise(320)} className="mt-4 self-start">
              <View ref={demoRef} collapsable={false}>
                <DemoButton label={t("demo.open")} hint={t("demo.openHint")} beckon />
              </View>
            </Animated.View>
          </View>

          {/* The face sits under the copy's last line and behind the button, like the design. */}
          <Animated.View entering={motion.rise(340, 28)} className="-mb-[52px] -mt-8 flex-1">
            <BeforeAfterPreview />
          </Animated.View>

          <View className="px-8">
            <Animated.View entering={motion.rise(520)}>
              {/* The root layout's guards move on to the marketplace once this is recorded. */}
              <PrimaryButton label={t("welcome.startExploring")} onPress={markStarted} />
            </Animated.View>
            <Animated.View entering={motion.rise(580)} className="mt-4 flex-row items-center justify-center gap-1.5">
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-label-lg text-foreground-muted">
                {t("welcome.haveAccount")}
              </Text>
              <TextLink label={t("welcome.signIn")} onPress={() => router.push("/sign-in")} />
            </Animated.View>
            <View className="mt-5">
              <FeatureRow delay={640} />
            </View>
          </View>
        </View>
      )}
      {revealed && <WelcomeHint language={languageRef} demo={demoRef} />}
    </View>
  );
}
