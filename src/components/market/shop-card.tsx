import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useThemeColors } from "@/theme/colors";

export type ShopCardData = {
  name: string;
  initials: string;
  /** Out of 5; null until the first review. */
  rating: number | null;
  products: number;
  city: string;
  verified: boolean;
};

/** A shop in "Shops you can trust": monogram, name with the Verified badge, rating, size and city. */
export function ShopCard({ shop, width, onPress }: { shop: ShopCardData; width: number; onPress?: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole={onPress ? "link" : undefined}
      disabled={!onPress}
      onPress={onPress}
      accessibilityLabel={`${shop.name}${shop.verified ? `, ${t("market.shop.verified")}` : ""}${shop.rating !== null ? `, ${shop.rating.toFixed(1)}` : ""}, ${t("market.shop.products", { count: shop.products })}, ${shop.city}`}
      style={{ width, backgroundColor: colors.marketCard, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cardEdge }}
      className="flex-row items-center gap-2.5 rounded-[14px] p-3 active:opacity-70"
    >
      <View
        className="h-[44px] w-[44px] items-center justify-center rounded-full"
        style={{ backgroundColor: colors.brand }}
      >
        <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[15px] text-on-brand">
          {shop.initials}
        </Text>
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-1">
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-left font-sans-semibold text-[14px] text-heading">
            {shop.name}
          </Text>
          {shop.verified ? <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={13} tintColor={colors.mark} /> : null}
        </View>
        <View className="flex-row items-center gap-1">
          {shop.rating !== null ? <SymbolView name={{ ios: "star.fill", android: "star" }} size={11} tintColor={colors.plusHoney} /> : null}
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
            {shop.rating !== null ? `${shop.rating.toFixed(1)} · ` : ""}
            {t("market.shop.products", { count: shop.products })}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <SymbolView name={{ ios: "mappin", android: "location_on" }} size={11} tintColor={colors.foregroundMuted} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
            {shop.city}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
