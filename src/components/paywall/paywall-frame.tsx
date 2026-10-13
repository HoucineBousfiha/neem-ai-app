import { Image } from "expo-image";
import { router, useNavigation } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * Frame for the paywall steps: the leaf backdrop, a back button (on later steps) and a close
 * button that leaves the whole paywall, scrolling content and a fixed footer for the actions.
 */
export function PaywallFrame({
  showBack = false,
  footer,
  children,
}: {
  showBack?: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const close = useClosePaywall();

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-row items-center justify-between px-5" style={{ paddingTop: insets.top + 8 }}>
        {showBack ? (
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("paywall.back")}
            onPress={() => router.back()}
            directional
          />
        ) : (
          <View />
        )}
        <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("paywall.close")} onPress={close} />
      </View>

      <ScrollView contentContainerClassName="px-6 pb-6" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>

      <View className="px-6 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
        {footer}
      </View>
    </View>
  );
}

/** Leaves the paywall from any of its steps, back to the screen that opened it. */
export function useClosePaywall() {
  const navigation = useNavigation();
  return () => {
    // The paywall is its own stack: going back in the parent (root) stack closes all of it.
    const root = navigation.getParent();
    if (root?.canGoBack()) return root.goBack();
    router.replace("/home");
  };
}
