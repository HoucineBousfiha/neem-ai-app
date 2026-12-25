import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import Animated, { Extrapolation, interpolate, type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { useThemeColors } from "@/theme/colors";

/** The bar's height under the status bar. */
export const COLLAPSING_BAR_HEIGHT = 56;

/** Back to the screen before, or Home when the page was opened directly (a link). */
export function BackButton() {
  const { t } = useTranslation();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/home"));
  return <GlassIconButton icon={{ ios: "chevron.left", android: "arrow_back" }} label={t("market.product.back")} size={44} onPress={back} directional />;
}

/**
 * Over a page with a hero (a product's photos, a shop's cover): back, and an optional control at the
 * end, always in reach. Once the hero has scrolled away a canvas bar fades in behind them with the
 * page's title, so the visitor keeps their bearings (solid, not glass: the buttons on it are glass).
 */
export function CollapsingBar({
  scrollY,
  reveal,
  title,
  end,
  below,
}: {
  scrollY: SharedValue<number>;
  /** The scroll offset at which the bar is fully shown. */
  reveal: number;
  title: string;
  end?: React.ReactNode;
  /** A second row that comes in with the bar (the page's section tabs), touchable once `shown`. */
  below?: { node: React.ReactNode; height: number; shown: boolean };
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const backdrop = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [reveal - 60, reveal], [0, 1], Extrapolation.CLAMP) }));
  const name = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [reveal - 10, reveal + 30], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.value, [reveal - 10, reveal + 30], [6, 0], Extrapolation.CLAMP) }],
  }));
  return (
    <View pointerEvents="box-none" className="absolute start-0 end-0 top-0" style={{ paddingTop: insets.top, height: insets.top + COLLAPSING_BAR_HEIGHT + 8 + (below?.height ?? 0) }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }, backdrop]}>
        <View className="absolute bottom-0 start-0 end-0" style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.searchFieldEdge }} />
      </Animated.View>
      <View pointerEvents="box-none" className="flex-row items-center gap-3 px-4" style={{ height: COLLAPSING_BAR_HEIGHT + 8 }}>
        <BackButton />
        <Animated.Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="flex-1 text-center font-sans-semibold text-[16px] text-heading"
          style={name}
        >
          {title}
        </Animated.Text>
        {/* Keeps the title centred when there is no control at the end. */}
        {end ?? <View style={{ width: 44 }} />}
      </View>
      {below ? (
        <Animated.View
          pointerEvents={below.shown ? "auto" : "none"}
          accessibilityElementsHidden={!below.shown}
          importantForAccessibility={below.shown ? "auto" : "no-hide-descendants"}
          style={[{ height: below.height }, backdrop]}
        >
          {below.node}
        </Animated.View>
      ) : null}
    </View>
  );
}
