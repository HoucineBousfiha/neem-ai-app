import { useScrollToTop } from "expo-router";
import { type ReactNode, useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { useAnimatedScrollHandler } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabEntrance } from "@/theme/motion";

import { useTabBarSpace } from "./tab-bar-space";
import { TabScrollMarker } from "./tab-scroll-marker";
import { PAGE_HEADER_HEIGHT } from "@/components/page/page-header";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";

/**
 * Frame for a tab: its name and an optional control in a header that stays put, then content that
 * scrolls and ends clear of the tab bar. Tapping the tab again glides back to the top. With
 * `onRefresh`, the page can be pulled to refresh (useNeemRefresh). Home, Categories and Cart draw
 * their own.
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
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);
  const { pull, refreshing, refreshControl } = useNeemRefresh(onRefresh);
  const entrance = useTabEntrance();
  const onScroll = useAnimatedScrollHandler((event) => {
    pull.set(Math.max(0, -event.contentOffset.y));
  });

  return (
    <View className="flex-1 bg-canvas">
      <View className="flex-row items-center justify-between gap-3 px-4" style={{ paddingTop: insets.top, height: insets.top + PAGE_HEADER_HEIGHT }}>
        <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[22px] text-heading">
          {title}
        </Text>
        {trailing}
      </View>
      <Animated.View style={[{ flex: 1 }, entrance]}>
        <TabScrollMarker>
          <Animated.ScrollView
            ref={scrollRef}
            className="flex-1"
            onScroll={onScroll}
            scrollEventThrottle={16}
            refreshControl={refreshControl}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tabBarSpace + 24 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {onRefresh && <PullIndicator pull={pull} refreshing={refreshing} center={8} />}
            {subtitle && (
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[15px] leading-[21px] text-foreground-muted">
                {subtitle}
              </Text>
            )}
            {children}
          </Animated.ScrollView>
        </TabScrollMarker>
      </Animated.View>
    </View>
  );
}
