import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { Skeleton } from "@/components/skeleton/skeleton";
import type { MarketCategory } from "@/lib/marketplace-meta";
import { isMarketLocale, pickLocalized } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { categoryIcon } from "./category-icon";

const DISC = 56;
export const CATEGORY_TILE_WIDTH = 76;

/** A category as a round picture with its name under it (Home's row). */
export function CategoryTile({ category, onPress }: { category: MarketCategory; onPress: () => void }) {
  const { i18n } = useTranslation();
  const colors = useThemeColors();
  const name = pickLocalized(category.names, isMarketLocale(i18n.language) ? i18n.language : "en");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} className="items-center active:opacity-60" style={{ width: CATEGORY_TILE_WIDTH }}>
      <View className="items-center justify-center rounded-full" style={{ width: DISC, height: DISC, backgroundColor: colors.marketBadge }}>
        <SymbolView name={categoryIcon(category.icon)} size={25} tintColor={colors.mark} />
      </View>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.15} className="mt-1.5 text-center font-sans-medium text-[12px] leading-[15px] text-foreground">
        {name}
      </Text>
    </Pressable>
  );
}

export function CategoryTileSkeleton() {
  return (
    <View className="items-center gap-2" style={{ width: CATEGORY_TILE_WIDTH }}>
      <Skeleton width={DISC} height={DISC} radius={DISC / 2} />
      <Skeleton width={52} height={11} />
    </View>
  );
}
