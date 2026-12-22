import { router } from "expo-router";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { Cascade } from "@/components/motion/cascade";
import { useAccount } from "@/lib/account";
import { useMotion } from "@/theme/motion";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";

/**
 * Frame for pages pushed from the menu or the avatar: the leaf backdrop, a glass back button, a
 * Playfair title with an optional subtitle, scrolling content and an optional fixed footer
 * (e.g. the Save button) and an optional control beside the back button. The title rises in and the page's blocks cascade in after it.
 * With `onRefresh`, the page can be pulled to refresh (useNeemRefresh).
 */
export function Subpage({
  title,
  subtitle,
  backLabel,
  trailing,
  footer,
  onRefresh,
  children,
}: {
  title: string;
  subtitle?: string;
  backLabel: string;
  /** A control at the end of the back button's row (e.g. the profile's Demo button). */
  trailing?: ReactNode;
  footer?: ReactNode;
  /** Pull to refresh: reloads what the page shows. */
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { state: account } = useAccount();
  const motion = useMotion();
  const { pull, refreshing, onScroll, refreshControl } = useNeemRefresh(onRefresh);

  // Restored as the only screen (after a restart, or from a link) there is nothing to go back to:
  // go to where this account belongs instead.
  const back = () => {
    if (router.canGoBack()) return router.back();
    const freeSimulation = account.status === "ready" && account.account.freeSimulation;
    router.replace(freeSimulation ? "/free-simulation" : "/home");
  };

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />

      <View className="flex-row items-center justify-between px-6" style={{ paddingTop: insets.top + 12 }}>
        <GlassIconButton
          icon={{ ios: "chevron.left", android: "arrow_back" }}
          label={backLabel}
          size={44}
          onPress={back}
          directional
        />
        {trailing}
      </View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        contentContainerClassName="px-6"
        contentContainerStyle={{ paddingBottom: footer ? 24 : insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
      >
        {/* In the space above the title (its top margin). */}
        {onRefresh && <PullIndicator pull={pull} refreshing={refreshing} center={12} />}
        <Animated.View entering={motion.rise(40, 18)}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-6 px-2 text-left font-display text-[34px] leading-[42px] text-heading"
          >
            {title}
          </Text>
        </Animated.View>
        {subtitle && (
          <Animated.View entering={motion.rise(110)}>
            <Text maxFontSizeMultiplier={1.3} className="mt-2 px-2 text-left font-sans text-body-lg text-foreground-muted">
              {subtitle}
            </Text>
          </Animated.View>
        )}
        <Cascade delay={180} step={80}>
          {children}
        </Cascade>
      </Animated.ScrollView>

      {footer && (
        <Animated.View entering={motion.rise(320)} className="px-6 pt-2" style={{ paddingBottom: insets.bottom + 12 }}>
          {footer}
        </Animated.View>
      )}
    </View>
  );
}
