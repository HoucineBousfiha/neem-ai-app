import { useClerk, useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NeemMark } from "@/components/brand/neem-mark";
import { TextLink } from "@/components/auth/form-bits";
import { GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { remoteImages } from "@/lib/remote-images";
import { displayFirstName } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";

const BREATH_MS = 1300;

/**
 * The hand-off right after sign-in (and on a launch whose account takes long to load): a short
 * welcome by name while the server creates the account and decides the free credit. The root
 * layout's guards leave this screen as soon as the account is ready.
 */
export default function AccountLoading() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const { state, retry } = useAccount();
  const { signOut } = useClerk();
  const { user } = useUser();
  const failed = state.status === "error";
  const name = displayFirstName(user);

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-8" style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}>
        <View className="flex-1 justify-center" accessibilityLiveRegion="polite">
          <Animated.View entering={FadeIn.duration(360)}>
            <GlassSurface radius={28} className="items-center px-6 py-9">
              <BreathingMark still={failed} />
              <Text className="mt-6 text-center font-display text-h2 text-heading">
                {failed
                  ? t("accountLoading.errorTitle")
                  : name
                    ? t("accountLoading.titleNamed", { name })
                    : t("accountLoading.title")}
              </Text>
              <Text className="mt-2 text-center font-sans text-body-lg text-foreground-muted">
                {failed ? t("accountLoading.errorSubtitle") : t("accountLoading.subtitle")}
              </Text>
            </GlassSurface>
          </Animated.View>
        </View>

        {failed && (
          <View className="items-center gap-5">
            <View className="self-stretch">
              <PrimaryButton label={t("accountLoading.retry")} onPress={retry} />
            </View>
            <TextLink label={t("accountLoading.signOut")} onPress={() => void signOut()} />
          </View>
        )}
      </View>
    </View>
  );
}

/** The Neem symbol, gently breathing while the account loads (still under Reduce Motion or on error). */
function BreathingMark({ still }: { still: boolean }) {
  const reduceMotion = useReducedMotion();
  const breath = useSharedValue(0);
  const animate = !still && !reduceMotion;

  useEffect(() => {
    breath.value = animate
      ? withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true)
      : withTiming(0, { duration: 200 });
  }, [animate, breath]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.72 + breath.value * 0.28,
    transform: [{ scale: 0.94 + breath.value * 0.08 }],
  }));

  return (
    <Animated.View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <NeemMark size={64} />
    </Animated.View>
  );
}
