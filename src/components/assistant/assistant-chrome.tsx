import { Image } from "@/components/app-image";
import { useColorScheme } from "nativewind";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";

import { LeafBadge } from "./leaf-badge";

// The top controls' height, below the status bar.
const BAR_HEIGHT = 52;

/** Where the floating top controls end: content starts (or fades in) below this. */
export function useAssistantTopInset() {
  return useSafeAreaInsets().top + 6 + BAR_HEIGHT;
}

/**
 * The assistant's scene: sunlit leaves on a cream wall, the same scene at night in dark mode (dark
 * already, so no dimming), softened a little so the conversation stays in front. Mirrored in Arabic.
 */
export function AssistantBackdrop() {
  const { colorScheme } = useColorScheme();
  const { width } = useWindowDimensions();
  return (
    <Image
      source={colorScheme === "dark" ? remoteImages.routineHeaderDark(width) : remoteImages.routineHeader(width)}
      style={{ position: "absolute", inset: 0, transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={200}
      blurRadius={6}
    />
  );
}

/**
 * The floating top controls: Back, a glass pill with the Neem leaf and the title in the middle,
 * and an optional control at the end (the "⋯" options). Drawn over the content, which fades under it.
 */
export function AssistantTopBar({
  title,
  accessibilityLabel,
  onBack,
  end,
}: {
  title: string;
  accessibilityLabel?: string;
  onBack: () => void;
  end?: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const topInset = useAssistantTopInset();

  return (
    <View className="absolute inset-x-0 top-0 flex-row items-center px-4" style={{ paddingTop: insets.top + 6, height: topInset }}>
      <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("assistant.back")} onPress={onBack} directional />
      <View className="flex-1 items-center px-3">
        <GlassSurface
          radius={20}
          className="h-10 flex-row items-center gap-2 pe-4 ps-1.5"
          // A long title (a saved conversation's first question) ends with "…" and leaves room around the pill.
          style={{ maxWidth: "80%" }}
          accessible
          accessibilityRole="header"
          accessibilityLabel={accessibilityLabel ?? title}
        >
          <LeafBadge size={28} />
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} ellipsizeMode="tail" className="text-left flex-shrink font-sans-semibold text-[16px] leading-[21px] text-heading">
            {title}
          </Text>
        </GlassSurface>
      </View>
      {end ?? <View className="w-10" />}
    </View>
  );
}
