import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { CategoryTile, CategoryTileSkeleton } from "@/components/market/category-tile";
import { SkeletonGroup } from "@/components/skeleton/skeleton";
import { ErrorState } from "@/components/states/error-state";
import { CartButton } from "@/components/market/cart-button";
import { TabScreen } from "@/components/tabs/tab-screen";
import { useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

const COLUMNS = 3;
const GAP = 12;

/**
 * Explore: the marketplace's categories, open to guests. Search, filters and the product lists
 * that each category opens arrive with the catalog in P1 (PLAN.md 7.6); until then a category says
 * its shops are setting up.
 */
export default function Explore() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const motion = useMotion();
  const { width } = useWindowDimensions();
  const meta = useMarketplaceMeta();
  const refreshMeta = useRefreshMarketplaceMeta();
  const tileWidth = Math.floor((width - 32 - GAP * (COLUMNS - 1)) / COLUMNS);
  const categories = meta.status === "ready" ? meta.meta.categories.filter((category) => !category.parentId) : [];

  return (
    <TabScreen title={t("market.explore.title")} subtitle={t("market.explore.subtitle")} onRefresh={refreshMeta} trailing={<CartButton />}>
      <Animated.View entering={motion.rise(100)} className="mt-6">
        <GlassSurface radius={24} className="flex-row items-center gap-3 px-5 py-4">
          <SymbolView name={{ ios: "storefront", android: "storefront" }} size={24} tintColor={colors.mark} />
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
              {t("market.explore.comingTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
              {t("market.explore.comingBody")}
            </Text>
          </View>
        </GlassSurface>
      </Animated.View>

      <Animated.View entering={motion.rise(160)} className="mt-7">
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="px-1 text-left font-display text-[24px] leading-[30px] text-heading">
          {t("market.explore.categories")}
        </Text>
        {meta.status === "error" && (
          <View className="mt-3">
            <ErrorState onRetry={meta.retry} />
          </View>
        )}
        <View className="mt-3 flex-row flex-wrap" style={{ gap: GAP }}>
          {meta.status === "loading" && (
            <SkeletonGroup label={t("simulationFlow.loading")} className="flex-row flex-wrap" style={{ gap: GAP }}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <CategoryTileSkeleton key={i} width={tileWidth} />
              ))}
            </SkeletonGroup>
          )}
          {categories.map((category) => (
            // Each category opens its products once shops list them (P1).
            <CategoryTile key={category.id} category={category} width={tileWidth} />
          ))}
        </View>
      </Animated.View>
    </TabScreen>
  );
}
