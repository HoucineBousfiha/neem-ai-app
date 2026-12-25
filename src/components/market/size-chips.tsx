import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import type { ProductDetail } from "@/lib/marketplace/catalog";
import { bestPrice } from "@/lib/marketplace/offer-choice";
import { formatMad, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/** A product's sizes, each with its best price (or "out of stock"), one chosen. */
export function SizeChips({ product, selected, locale, onSelect }: { product: ProductDetail; selected: string | null; locale: MarketLocale; onSelect: (variantId: string) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View accessibilityRole="radiogroup">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
        {t("market.product.size")}
      </Text>
      <View className="mt-2.5 flex-row flex-wrap gap-2">
        {product.variants.map((variant) => {
          const active = variant.id === selected;
          const price = bestPrice(product.offers, variant.id);
          return (
            <Pressable
              key={variant.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${variant.label}, ${price !== null ? formatMad(price, locale) : t("market.product.outOfStock")}`}
              onPress={() => !active && onSelect(variant.id)}
              className={`min-w-[88px] items-center rounded-[12px] px-4 py-2 ${active ? "" : GLASS_LITE}`}
              style={[active && { backgroundColor: colors.brand }, price === null && !active && { opacity: 0.55 }]}
            >
              <Text maxFontSizeMultiplier={1.2} className={`text-left font-sans-semibold text-[15px] ${active ? "text-on-brand" : "text-heading"}`}>
                {variant.label}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className={`text-left font-sans text-[12px] ${active ? "text-on-brand" : "text-foreground-muted"}`} style={active ? { opacity: 0.85 } : undefined}>
                {price !== null ? formatMad(price, locale) : t("market.product.outOfStock")}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
