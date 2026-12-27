import { useScrollToTop } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { useThemeColors } from "@/theme/colors";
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
 *
 * `scrolled` takes the name's place in the header once the page has moved past `scrolledAt`: the
 * short version of what stood at the top (Profile's photo, name and plan).
 */
export function TabScreen({
  title,
  subtitle,
  trailing,
  scrolled,
  scrolledAt = 0,
  onRefresh,
  children,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  scrolled?: ReactNode;
  /** The scroll offset at which `scrolled` is fully shown. */
  scrolledAt?: number;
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
  const colors = useThemeColors();
  const scrollY = useSharedValue(0);
  const swaps = scrolled != null;
  // Follows the finger over the last points before `scrolledAt`: nothing pops or jumps.
  const compact = useAnimatedStyle(() => ({ opacity: swaps ? interpolate(scrollY.get(), [scrolledAt - 20, scrolledAt], [0, 1], Extrapolation.CLAMP) : 0 }));
  const name = useAnimatedStyle(() => ({ opacity: swaps ? interpolate(scrollY.get(), [scrolledAt - 40, scrolledAt - 20], [1, 0], Extrapolation.CLAMP) : 1 }));
  // Out of sight, the short version catches no taps and isn't read aloud.
  const [compactOn, setCompactOn] = useState(false);
  useAnimatedReaction(
    () => swaps && scrollY.get() > scrolledAt - 10,
    (now, before) => {
      if (now !== before) scheduleOnRN(setCompactOn, now);
    },
    [swaps, scrolledAt],
  );
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
    pull.set(Math.max(0, -event.contentOffset.y));
  });

  return (
    <View className="flex-1 bg-canvas">
      <View className="flex-row items-center justify-between gap-3 px-4" style={{ paddingTop: insets.top, height: insets.top + PAGE_HEADER_HEIGHT }}>
        <View className="h-full flex-1 justify-center">
          <Animated.View style={name} accessibilityElementsHidden={compactOn} importantForAccessibility={compactOn ? "no-hide-descendants" : "auto"}>
            <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[22px] text-heading">
              {title}
            </Text>
          </Animated.View>
          {swaps && (
            <Animated.View
              pointerEvents={compactOn ? "auto" : "none"}
              accessibilityElementsHidden={!compactOn}
              importantForAccessibility={compactOn ? "auto" : "no-hide-descendants"}
              className="absolute inset-0 justify-center"
              style={compact}
            >
              {scrolled}
            </Animated.View>
          )}
        </View>
        {trailing}
        <Animated.View pointerEvents="none" className="absolute bottom-0 end-0 start-0" style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.cardEdge }, compact]} />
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
            automaticallyAdjustKeyboardInsets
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
