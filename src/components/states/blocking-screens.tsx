import { reloadAppAsync } from "expo";
import { Image } from "@/components/app-image";
import * as SplashScreen from "expo-splash-screen";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Linking, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ErrorState } from "@/components/states/error-state";
import { remoteImages } from "@/lib/remote-images";
import { storeUrl } from "@/lib/support";
import { useThemeColors } from "@/theme/colors";

/**
 * Screens shown in place of the whole app. They depend on nothing a crash may have broken (no
 * router, Clerk or account), only the language, the theme and the safe area.
 */
function BlockingScreen({ children }: { children: ReactNode }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();

  // Shown before the launch animation ran, the native splash would still cover it.
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
      <View className="flex-1 justify-center px-6" style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 24 }}>
        {children}
      </View>
    </View>
  );
}

/** Rendering crashed (the root error boundary; Sentry has the error). Try again restarts the JavaScript. */
export function CrashScreen() {
  const { t } = useTranslation();
  return (
    <BlockingScreen>
      <ErrorState
        reason="error"
        title={t("states.crashTitle")}
        body={t("states.crashBody")}
        onRetry={() => void reloadAppAsync("Crash screen: try again")}
      />
    </BlockingScreen>
  );
}

/** This store version is older than the server's minimum (`useUpdateRequired`): the store page, nothing else. */
export function UpdateRequiredScreen() {
  const { t } = useTranslation();
  const url = storeUrl;
  return (
    <BlockingScreen>
      <ErrorState
        reason="error"
        icon={{ ios: "arrow.down.circle", android: "system_update" }}
        title={t("states.updateTitle")}
        body={t("states.updateBody")}
        retryLabel={t("states.updateAction")}
        retryIcon={{ ios: "arrow.down", android: "download" }}
        onRetry={url ? () => void Linking.openURL(url) : undefined}
      />
    </BlockingScreen>
  );
}
