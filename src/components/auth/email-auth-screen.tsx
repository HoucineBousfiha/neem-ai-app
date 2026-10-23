import { Image } from "@/components/app-image";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

type Props = {
  title: string;
  subtitle: string;
  /** Defaults to leaving the screen; flows with steps pass their own "previous step". */
  onBack?: () => void;
  children: ReactNode;
  /** Pinned under the form, e.g. "Don't have an account? Sign up". */
  footer?: ReactNode;
  /** Shown above the title in place of the logo lockup, e.g. the envelope on "Check your email". */
  illustration?: ReactNode;
};

/** Shared frame of the email sign-in, sign-up and password reset screens. */
// Opened from a link or after a reload there may be no history: return to the sign-in options.
const leave = () => (router.canGoBack() ? router.back() : router.replace("/sign-in"));

export function EmailAuthScreen({ title, subtitle, onBack = leave, children, footer, illustration }: Props) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }}
        >
          <View className="ms-5 h-11 justify-center">
            <GlassIconButton
              icon={{ ios: "chevron.left", android: "arrow_back" }}
              label={t("emailAuth.back")}
              onPress={onBack}
              directional
            />
          </View>

          <View className="flex-1 px-8">
            {/* Re-keyed with the title below, so a step's illustration rises in with it. */}
            <Animated.View key={illustration ? `art-${title}` : "lockup"} entering={motion.rise(40)} className="mt-2 self-center">
              {illustration ?? <BrandLockup />}
            </Animated.View>

            {/* Re-keyed by the step's title, so the next step (e.g. the email code) rises in too. */}
            <Animated.View key={title} entering={motion.rise(120)}>
              <Text className={`${illustration ? "mt-4" : "mt-8"} text-center font-display text-[30px] leading-[36px] text-heading`}>{title}</Text>
              <Text className="mt-2 text-center font-sans text-body-lg text-foreground-muted">{subtitle}</Text>
            </Animated.View>

            {/* The form floats on a glass card over the leaves. */}
            <Animated.View entering={motion.rise(220, 24)} layout={motion.layout}>
              <GlassSurface radius={28} className="mt-8 gap-5 p-5">
                {children}
              </GlassSurface>
            </Animated.View>

            {footer && (
              <Animated.View entering={motion.fadeIn} className="mt-auto items-center pt-8">
                {footer}
              </Animated.View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
