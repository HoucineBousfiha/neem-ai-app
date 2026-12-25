import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Cascade } from "@/components/motion/cascade";
import { useAccount } from "@/lib/account";
import { useThemeColors } from "@/theme/colors";
import { HeaderBack, PageHeader } from "@/components/page/page-header";
import { PullIndicator, useNeemRefresh } from "@/components/refresh/neem-refresh";

/**
 * Frame for every page pushed over the tabs: the standard header (Back, the page's name, an optional
 * action), scrolling content, and an optional footer that stays in reach (Save, Checkout). With
 * `onRefresh`, the page can be pulled to refresh (useNeemRefresh).
 */
export function Subpage({
  title,
  subtitle,
  backLabel,
  trailing,
  tabs,
  footer,
  onRefresh,
  children,
}: {
  title: string;
  subtitle?: string;
  backLabel: string;
  /** The page's action, at the header's end (Edit, a cart button). */
  trailing?: ReactNode;
  /** Tabs pinned under the header (TextTabs): what the page lists. */
  tabs?: ReactNode;
  footer?: ReactNode;
  /** Pull to refresh: reloads what the page shows. */
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { state: account } = useAccount();
  const colors = useThemeColors();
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
      <PageHeader title={title} start={<HeaderBack label={backLabel} onPress={back} />} end={trailing} />
      {tabs}

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        contentContainerClassName="px-4"
        contentContainerStyle={{ paddingBottom: footer ? 24 : insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {onRefresh && <PullIndicator pull={pull} refreshing={refreshing} center={12} />}
        {subtitle && (
          <Text maxFontSizeMultiplier={1.3} className="px-6 pt-1 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
            {subtitle}
          </Text>
        )}
        <Cascade delay={40} step={40}>
          {children}
        </Cascade>
      </Animated.ScrollView>

      {footer && (
        <View className="px-4 pt-3" style={{ paddingBottom: insets.bottom + 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}>
          {footer}
        </View>
      )}
    </View>
  );
}
