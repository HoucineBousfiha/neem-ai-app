import { Image } from "@/components/app-image";
import type { ReactNode } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

import { TAB_BAR_SPACE } from "./tab-bar-space";
import { TabHeader } from "./tab-header";

/**
 * Shared frame for the main tab screens: the leaf backdrop, safe-area padding, room for the
 * floating tab bar, the greeting header with the menu, and an optional Playfair title with a subtitle.
 * A screen whose content scrolls passes `scrollsUnderTabBar`: its scroll view then runs to the bottom
 * edge, behind the glass tab bar, and leaves the tab bar's room inside its content (useTabBarSpace).
 */
export function TabScreen({
  title,
  subtitle,
  scrollsUnderTabBar = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  scrollsUnderTabBar?: boolean;
  children?: ReactNode;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();

  return (
    <View className="flex-1 bg-canvas">
      <Image
        source={remoteImages.welcomeLeaves(viewport)}
        style={{ position: "absolute", inset: 0, opacity: colors.leavesOpacity }}
        contentFit="cover"
        cachePolicy="memory-disk"
      />

      <View className="flex-1 px-6" style={{ paddingTop: insets.top + 12, paddingBottom: scrollsUnderTabBar ? 0 : insets.bottom + TAB_BAR_SPACE }}>
        <TabHeader />
        {title && (
          <View className="mt-10 px-2">
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.2}
              className="text-left font-display text-[36px] leading-[42px] text-heading"
            >
              {title}
            </Text>
            {subtitle && (
              <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-body-lg text-foreground-muted">
                {subtitle}
              </Text>
            )}
          </View>
        )}
        {children}
      </View>
    </View>
  );
}
