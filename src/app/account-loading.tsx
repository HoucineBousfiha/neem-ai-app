import { useClerk, useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TextLink } from "@/components/auth/form-bits";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { WelcomeIllustration } from "@/components/welcome/welcome-illustration";
import { useAccount } from "@/lib/account";
import { remoteImages } from "@/lib/remote-images";
import { displayFirstName } from "@/lib/user-name";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * The hand-off right after sign-in (and on a launch whose account takes long to load): a short
 * welcome by name over an illustration of their space being set up, while the server creates the
 * account and decides the free credit. The root layout's guards leave this screen as soon as the
 * account is ready.
 */
export default function AccountLoading() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const motion = useMotion();
  const { state, retry } = useAccount();
  const { signOut } = useClerk();
  const { user } = useUser();
  const failed = state.status === "error";
  const name = displayFirstName(user);
  const artSize = Math.min(viewport.width - 32, 360);

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-8" style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}>
        <View className="flex-1 items-center justify-center" accessibilityLiveRegion="polite">
          <Animated.View entering={motion.fadeIn}>
            <WelcomeIllustration size={artSize} still={failed} />
          </Animated.View>
          <Animated.View entering={motion.rise(200)} className="self-stretch">
            <Text className="mt-4 text-center font-display text-h2 text-heading">
              {failed
                ? t("accountLoading.errorTitle")
                : name
                  ? t("accountLoading.titleNamed", { name })
                  : t("accountLoading.title")}
            </Text>
            <Text className="mt-2 text-center font-sans text-body-lg text-foreground-muted">
              {failed ? t("accountLoading.errorSubtitle") : t("accountLoading.subtitle")}
            </Text>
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
