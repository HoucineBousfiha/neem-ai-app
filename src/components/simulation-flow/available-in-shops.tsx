import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { type ListingCard, productHref, useCatalog } from "@/lib/marketplace/catalog";
import { useMarketCity } from "@/lib/marketplace/city";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";
import { formatMad, isMarketLocale } from "@/shared/marketplace";

/**
 * "Available from N shops · from 149,00 MAD": the scanned product found in the marketplace, for the
 * buyer's city, leading to its page and offers. Nothing shows while it is looked up or when no shop
 * sells it: a bonus, never a wait.
 */
export function AvailableInShops({ scanId, className = "" }: { scanId: string | null; className?: string }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const { fadeIn } = useMotion();
  const city = useMarketCity();
  const { state } = useCatalog<{ listing: ListingCard | null }>(scanId ? `/api/product-scans/${scanId}/listing?city=${city}` : null);
  const listing = state.status === "ready" ? state.data.listing : null;
  if (!listing) return null;

  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const title = t(listing.shopCount === 1 ? "productAnalysis.availableOne" : "productAnalysis.availableMany", { count: listing.shopCount });
  const price = t("productAnalysis.availableFrom", { price: formatMad(listing.price, locale) });
  return (
    <Animated.View entering={fadeIn} className={className}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${price}`}
        accessibilityHint={t("productAnalysis.availableHint")}
        onPress={() => router.push(productHref(listing.slug))}
        className={`min-h-[52px] flex-row items-center gap-3 rounded-full py-2 pe-4 ps-2 ${GLASS_LITE}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
      >
        <View className="h-9 w-9 items-center justify-center rounded-full bg-accent">
          <SymbolView name={{ ios: "bag", android: "shopping_bag" }} size={17} tintColor={colors.mark} />
        </View>
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans-semibold text-[14px] text-heading">
            {title}
          </Text>
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans text-[12px] text-foreground-muted">
            {price}
          </Text>
        </View>
        <SymbolView
          name={{ ios: "chevron.right", android: "chevron_right" }}
          size={13}
          tintColor={colors.foregroundMuted}
          style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
        />
      </Pressable>
    </Animated.View>
  );
}
