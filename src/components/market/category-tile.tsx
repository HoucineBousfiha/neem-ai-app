import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { Skeleton } from "@/components/skeleton/skeleton";
import type { MarketCategory } from "@/lib/marketplace-meta";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

import { categoryIcon } from "./category-icon";

/**
 * A category as a soft glass tile with its icon over its name (Home's row and Explore's grid, as in
 * design/Home-page-new-vision.png). Light glass: many of them sit side by side.
 */
export function CategoryTile({
  category,
  width,
  compact = false,
  onPress,
}: {
  category: MarketCategory;
  width: number;
  /** Shorter tile for Home's row, where four fit across the screen. */
  compact?: boolean;
  onPress?: () => void;
}) {
  const { i18n } = useTranslation();
  const colors = useThemeColors();
  const press = usePressScale(0.95);
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const name = pickLocalized(category.names, locale);

  const tile = (
    <Animated.View style={[press.style, { width }]} className={`${compact ? "h-[74px] gap-1.5 rounded-[20px]" : "h-[92px] gap-2 rounded-[22px]"} items-center justify-center px-1.5 ${GLASS_LITE}`}>
      <SymbolView name={categoryIcon(category.icon)} size={compact ? 22 : 26} tintColor={colors.mark} />
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} className={`font-sans-semibold ${compact ? "text-[12px]" : "text-[13px]"} text-heading`}>
        {name}
      </Text>
    </Animated.View>
  );
  // Without a place to open (no products listed yet), the tile is just a label, not a button.
  if (!onPress) return <View accessible accessibilityLabel={name}>{tile}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      {tile}
    </Pressable>
  );
}

export function CategoryTileSkeleton({ width, compact = false }: { width: number; compact?: boolean }) {
  return (
    <View style={{ width }}>
      <Skeleton width={width} height={compact ? 74 : 92} radius={compact ? 20 : 22} />
    </View>
  );
}
