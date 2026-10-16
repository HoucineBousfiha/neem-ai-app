import { useClerk } from "@clerk/expo";
import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand/brand-lockup";
import { TextLink } from "@/components/auth/form-bits";
import { GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useAccount } from "@/lib/account";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * Shown right after sign-in while the server creates the account and decides the free credit.
 * The root layout's guards leave this screen as soon as the account is ready.
 */
export default function AccountLoading() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const { state, retry } = useAccount();
  const { signOut } = useClerk();
  const failed = state.status === "error";

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-8" style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}>
        <BrandLockup />

        <View className="flex-1 justify-center" accessibilityLiveRegion="polite">
          <GlassSurface radius={28} className="items-center px-6 py-8">
            {!failed && <ActivityIndicator size="large" color={colors.mark} />}
            <Text className={`${failed ? "" : "mt-6 "}text-center font-display text-h2 text-heading`}>
              {failed ? t("accountLoading.errorTitle") : t("accountLoading.title")}
            </Text>
            <Text className="mt-2 text-center font-sans text-body-lg text-foreground-muted">
              {failed ? t("accountLoading.errorSubtitle") : t("accountLoading.subtitle")}
            </Text>
          </GlassSurface>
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
