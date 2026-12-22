import { useScrollToTop } from "expo-router";
import { type ReactNode, useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useMotion } from "@/theme/motion";

import { useTabBarSpace } from "./tab-bar-space";
import { PageBackdrop } from "@/components/page/page-backdrop";

/**
 * Shared frame for the marketplace tabs (Explore, Simulate, Cart, Profile): the leaf backdrop, a
 * Playfair title with an optional subtitle and an optional control at the end of the title's row,
 * then content that scrolls behind the floating tab bar and still ends clear of it (and of the
 * floating Neem Plus button). Tapping the tab again glides back to the top. Home draws its own header.
 */
export function TabScreen({
  title,
  subtitle,
  trailing,
  children,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const tabBarSpace = useTabBarSpace();
  const motion = useMotion();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);

  return (
    <View className="flex-1 bg-canvas">
      <PageBackdrop />
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 20, paddingBottom: tabBarSpace + 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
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
      </ScrollView>
    </View>
  );
}
