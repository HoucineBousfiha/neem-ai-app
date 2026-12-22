import { type Href, router } from "expo-router";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { useMotion } from "@/theme/motion";
import { PageBackdrop } from "@/components/page/page-backdrop";

/**
 * Frame for a page pushed over the tabs that scrolls on its own (My routine, for instance): the
 * leaf backdrop, a glass back button with an optional control at the end of its row, then a
 * Playfair title and subtitle. Unlike Subpage, the children own the rest of the screen.
 */
export function PageFrame({
  title,
  subtitle,
  backLabel,
  fallback,
  trailing,
  children,
}: {
  title: string;
  subtitle?: string;
  backLabel: string;
  /** Where Back goes when there is nothing to go back to (opened on its own, from a link). */
  fallback: Href;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const motion = useMotion();

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      <View className="flex-1 px-6" style={{ paddingTop: insets.top + 12 }}>
        <View className="flex-row items-center justify-between">
          <GlassIconButton
            icon={{ ios: "chevron.left", android: "arrow_back" }}
            label={backLabel}
            size={44}
            onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
            directional
          />
          {trailing}
        </View>
        <Animated.View entering={motion.rise(40, 18)} className="mt-5 px-2">
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[36px] leading-[42px] text-heading">
            {title}
          </Text>
          {subtitle && (
            <Text maxFontSizeMultiplier={1.3} className="mt-2 text-left font-sans text-body-lg text-foreground-muted">
              {subtitle}
            </Text>
          )}
        </Animated.View>
        {children}
      </View>
    </View>
  );
}
