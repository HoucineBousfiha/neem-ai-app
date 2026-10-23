import { Image } from "@/components/app-image";
import { router, useNavigation } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/**
 * Frame for the paywall steps: the backdrop, a back button (on later steps) and a close button
 * that leaves the whole paywall, the content and a fixed footer for the actions.
 *
 * `night` is the dark leaf photo (dark in every appearance, so the status bar stays light). There,
 * the first step leaves the paywall with a back chevron at the start instead of a close button,
 * and the content fills the screen without scrolling (it only scrolls if large text overflows it).
 * `sunlit` is the golden leaf photo of the plans, dimmed to a soft forest shade in every appearance
 * (deeper in dark mode), so text on it is cream like on `night`; the glass cards keep their own colors.
 */
export function PaywallFrame({
  showBack = false,
  backdrop = "leaves",
  footer,
  children,
}: {
  showBack?: boolean;
  backdrop?: "leaves" | "night" | "sunlit";
  footer: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const close = useClosePaywall();
  const photo = backdrop === "night";
  // Both photos are dimmed in every appearance: night glass controls and a light status bar.
  const dimmed = photo || backdrop === "sunlit";
  const tone = dimmed ? "night" : "canvas";

  return (
    <View className={dimmed ? "flex-1" : "flex-1 bg-canvas"} style={dimmed ? { backgroundColor: colors.forestDeep } : undefined}>
      {dimmed && <StatusBar style="light" />}
      {photo ? (
        <>
          <Image
            source={remoteImages.paywallBackdrop(viewport)}
            // Anchored to the top and shifted toward the end of the photo, so the leaf and its drop
            // stay whole in the top corner beside the headline on every screen size.
            style={{ position: "absolute", inset: 0 }}
            contentFit="cover"
            contentPosition={{ top: 0, left: "64%" }}
            cachePolicy="memory-disk"
          />
          {/* Deepens the top (headline) and the bottom (actions) so cream text reads over the bokeh. */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              inset: 0,
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.paywallScrim} 0%, rgba(0, 0, 0, 0) 32%, rgba(0, 0, 0, 0) 62%, ${colors.paywallScrim} 100%)`,
            }}
          />
        </>
      ) : backdrop === "sunlit" ? (
        <>
          <Image
            source={remoteImages.paywallPlansBackdrop(viewport)}
            style={{ position: "absolute", inset: 0 }}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              inset: 0,
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.plansScrimTop} 0%, ${colors.plansScrimMiddle} 45%, ${colors.plansScrimBottom} 100%)`,
            }}
          />
        </>
      ) : (
        <Image
          source={remoteImages.welcomeLeaves(viewport)}
          style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      )}

      <View className="flex-row items-center justify-between px-5" style={{ paddingTop: insets.top + 8 }}>
        {showBack ? (
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("paywall.back")}
            onPress={() => router.back()}
            directional
            tone={tone}
          />
        ) : photo ? (
          // First step over the photo: the way out is a back chevron to the screen that opened it.
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={t("paywall.close")}
            onPress={close}
            directional
            tone={tone}
          />
        ) : (
          <View />
        )}
        {photo && !showBack ? null : (
          <GlassIconButton icon={{ ios: "xmark", android: "close" }} label={t("paywall.close")} onPress={close} tone={tone} />
        )}
      </View>

      <ScrollView
        // Fills the height between the controls and the footer, so steps can place content within it.
        contentContainerClassName={photo ? "grow px-6 pb-2" : backdrop === "sunlit" ? "grow px-6 pt-2" : "px-6 pb-6"}
        showsVerticalScrollIndicator={false}
        // Doesn't bounce when everything fits, so the screen feels fixed.
        alwaysBounceVertical={false}
      >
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
