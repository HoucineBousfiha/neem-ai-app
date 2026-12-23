import { useScrollToTop } from "expo-router";
import { type ReactNode, useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarScroll } from "@/lib/tab-bar-scroll";
import { useMotion, useTabEntrance } from "@/theme/motion";

import { useTabBarSpace } from "./tab-bar-space";
import { TabScrollMarker } from "./tab-scroll-marker";
import { PageBackdrop } from "@/components/page/page-backdrop";
import { StatusVeil } from "@/components/page/status-veil";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";

/**
 * Shared frame for the marketplace tabs (Explore, Simulate, Cart, Profile): the leaf backdrop, a
 * Playfair title with an optional subtitle and an optional control at the end of the title's row,
 * then content that scrolls behind the floating tab bar and still ends clear of it (and of the
 * floating Neem Plus button). Tapping the tab again glides back to the top. With `onRefresh`, the page
 * can be pulled to refresh (useNeemRefresh). Home draws its own header.
 */
export function TabScreen({
  title,
  subtitle,
  trailing,
  onRefresh,
  children,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  /** Pull to refresh: reloads what the page shows. */
  onRefresh?: () => Promise<unknown>;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const motion = useMotion();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const { pull, refreshing, refreshControl } = useNeemRefresh(onRefresh);
  // The tab bar steps aside while reading down and comes back on the way up.
  const tabBarScroll = useTabBarScroll();
  const entrance = useTabEntrance();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
    pull.set(Math.max(0, -event.contentOffset.y));
    tabBarScroll(event.contentOffset.y, event.contentSize.height, event.layoutMeasurement.height);
  });

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      <Animated.View style={[{ flex: 1 }, entrance]}>
        <TabScrollMarker>
          <Animated.ScrollView
            ref={scrollRef}
            className="flex-1"
            onScroll={onScroll}
            scrollEventThrottle={16}
            refreshControl={refreshControl}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 20, paddingBottom: tabBarSpace + 24 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* In the space between the status bar and the title. */}
            {onRefresh && <PullIndicator pull={pull} refreshing={refreshing} center={insets.top + 10} />}
            <Animated.View entering={motion.rise(20, 18)} className="flex-row items-center justify-between gap-3 px-1">
              <View className="flex-1">
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-display text-[36px] leading-[42px] text-heading">
                  {title}
                </Text>
                {subtitle && (
                  <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-left font-sans text-body-lg text-foreground-muted">
                    {subtitle}
                  </Text>
                )}
              </View>
              {trailing}
            </Animated.View>
            {children}
          </Animated.ScrollView>
        </TabScrollMarker>
      </Animated.View>
      <StatusVeil scrollY={scrollY} />
    </View>
  );
}
