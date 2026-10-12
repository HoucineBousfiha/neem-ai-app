import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand-lockup";
import { ProfileButton } from "@/components/profile/profile-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/** Placeholder home until the main app exists; the profile sheet handles the session and settings. */
export default function Home() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const { user } = useUser();

  const name = user?.firstName || user?.fullName || user?.primaryEmailAddress?.emailAddress.split("@")[0];

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-8" style={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }}>
        <View className="flex-row items-center justify-between">
          <BrandLockup />
          <ProfileButton />
        </View>

        <View className="flex-1 justify-center">
          <Text className="font-display text-[38px] leading-[44px] text-heading">
            {name ? t("home.greeting", { name }) : t("home.greetingNoName")}
          </Text>
          <Text className="mt-3 font-sans text-body-lg text-foreground">{t("home.subtitle")}</Text>
        </View>
      </View>
    </View>
  );
}
