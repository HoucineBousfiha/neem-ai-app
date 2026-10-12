import { useClerk, useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, Pressable, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLockup } from "@/components/brand-lockup";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { currentLanguage } from "@/i18n";
import { useApi } from "@/lib/api";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/** Placeholder home until the simulation flow exists: greets the user and manages the session. */
export default function Home() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const { user } = useUser();
  const { signOut } = useClerk();
  const api = useApi();
  const [deleting, setDeleting] = useState(false);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    // Mirror the Clerk profile and app language into Neon (via Inngest). Also covers local dev,
    // where Clerk's webhook can't reach the dev server.
    api("/api/me", { method: "POST", json: { locale: currentLanguage() } }).catch((err) =>
      console.warn("User sync failed:", err),
    );
  }, [userId, api]);

  const name = user?.firstName || user?.fullName || user?.primaryEmailAddress?.emailAddress.split("@")[0];

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api("/api/me", { method: "DELETE" });
      // Inngest deletes the user from Neon and Clerk; end the session here right away.
      await signOut();
    } catch (err) {
      console.error("Account deletion failed:", err);
      Alert.alert(t("home.deleteFailed"));
      setDeleting(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(t("home.deleteConfirmTitle"), t("home.deleteConfirmMessage"), [
      { text: t("home.cancel"), style: "cancel" },
      { text: t("home.deleteConfirm"), style: "destructive", onPress: deleteAccount },
    ]);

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

        <View className="flex-1 justify-center">
          <Text className="font-display text-[38px] leading-[44px] text-heading">
            {name ? t("home.greeting", { name }) : t("home.greetingNoName")}
          </Text>
          <Text className="mt-3 font-sans text-body-lg text-foreground">{t("home.subtitle")}</Text>
        </View>

        <View className="gap-4">
          <PrimaryButton label={t("home.signOut")} onPress={() => void signOut()} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("home.deleteAccount")}
            accessibilityState={{ busy: deleting, disabled: deleting }}
            disabled={deleting}
            onPress={confirmDelete}
          >
            {({ pressed }) => (
              <View
                className="h-[50px] flex-row items-center justify-center rounded-full border border-error/60"
                style={{ opacity: pressed ? 0.7 : 1 }}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color={colors.danger} />
                ) : (
                  <Text className="font-sans-medium text-label-lg text-error">{t("home.deleteAccount")}</Text>
                )}
              </View>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}
