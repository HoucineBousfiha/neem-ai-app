import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { formatMad, isMarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

import { categoryIcon } from "./category-icon";

export type ProductCardData = {
  name: string;
  brand: string;
  /** Category icon name, drawn on the studio backdrop while the listing has no photo. */
  kind: string;
  shop: { name: string; initials: string };
  price: number;
  wasPrice?: number;
  rating: number;
  simulatable: boolean;
};

/**
 * A listing as in design/Home-page-new-vision.png: photo with the favourite heart and the
 * "AI Simulate" badge, name, brand, shop, price, then Simulate and Add. Light glass, since many sit
 * side by side. Without a photo the product's category icon stands on a studio backdrop.
 */
export function ProductCard({
  product,
  width,
  favourite,
  added,
  onFavourite,
  onSimulate,
  onAdd,
}: {
  product: ProductCardData;
  width: number;
  favourite: boolean;
  added: boolean;
  onFavourite: () => void;
  onSimulate: () => void;
  onAdd: () => void;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const discount = product.wasPrice ? Math.round((1 - product.price / product.wasPrice) * 100) : 0;

  return (
    <View
      style={{ width, boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 22, spreadDistance: -10, color: colors.glassShadow }] }}
      className={`overflow-hidden rounded-[24px] ${GLASS_LITE}`}
    >
      <View
        style={{
          height: width * 0.74,
          experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.studio} 0%, ${colors.studioDeep} 100%)`,
        }}
        className="items-center justify-center"
      >
        {/* A stone pedestal under the product, like the shop photos in the design. */}
        <View className="absolute bottom-[14%] h-[18px] w-[46%] rounded-[50%]" style={{ backgroundColor: colors.studioDeep }} />
        <SymbolView name={categoryIcon(product.kind)} size={width * 0.24} weight="light" tintColor={colors.mark} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favourite ? t("market.card.unfavourite") : t("market.card.favourite")}
          accessibilityState={{ selected: favourite }}
          hitSlop={8}
          onPress={onFavourite}
          className={`absolute start-2 top-2 h-8 w-8 items-center justify-center rounded-full ${GLASS_LITE}`}
        >
          <SymbolView
            name={favourite ? { ios: "heart.fill", android: "favorite" } : { ios: "heart", android: "favorite_border" }}
            size={15}
            weight="medium"
            tintColor={favourite ? colors.danger : colors.heading}
          />
        </Pressable>

        {product.simulatable ? (
          <View className={`absolute end-2 top-2.5 flex-row items-center gap-1 rounded-full px-2 py-[3px] ${GLASS_LITE}`}>
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={10} weight="semibold" tintColor={colors.mark} />
            <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[10px] text-mark">
              {t("market.card.aiSimulate")}
            </Text>
          </View>
        ) : null}

        {discount > 0 ? (
          <View className="absolute bottom-2.5 start-2.5 rounded-full px-2 py-0.5" style={{ backgroundColor: colors.danger }}>
            <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[11px] text-white">
              −{discount}%
            </Text>
          </View>
        ) : null}
      </View>

      <View className="gap-[3px] px-3 pb-3 pt-2">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] leading-[19px] text-heading">
          {product.name}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[12px] text-foreground-muted">
          {product.brand}
        </Text>
        <View className="flex-row items-center gap-1.5">
          <View className="h-[18px] w-[18px] items-center justify-center rounded-full bg-brand">
            <Text maxFontSizeMultiplier={1} className="font-sans-semibold text-[7px] text-on-brand">
              {product.shop.initials}
            </Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[12px] text-foreground">
            {product.shop.name}
          </Text>
          <SymbolView name={{ ios: "star.fill", android: "star" }} size={10} tintColor={colors.plusHoney} />
          <Text maxFontSizeMultiplier={1.1} className="font-sans-medium text-[11px] text-foreground-muted">
            {product.rating.toFixed(1)}
          </Text>
        </View>
        <View className="flex-row items-baseline gap-1.5">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
            {formatMad(product.price, locale)}
          </Text>
          {product.wasPrice ? (
            <Text maxFontSizeMultiplier={1.1} className="font-sans text-[12px] text-foreground-subtle line-through">
              {formatMad(product.wasPrice, locale)}
            </Text>
          ) : null}
        </View>

        <View className="mt-1 flex-row gap-1.5">
          {product.simulatable ? (
            <CardButton
              label={t("market.card.simulate")}
              icon={{ ios: "sparkles", android: "auto_awesome" }}
              onPress={onSimulate}
            />
          ) : null}
          <CardButton
            solid
            label={added ? t("market.card.added") : t("market.card.add")}
            icon={added ? { ios: "checkmark", android: "check" } : { ios: "cart", android: "shopping_cart" }}
            onPress={onAdd}
          />
        </View>
      </View>
    </View>
  );
}

/** Small capsule inside a card: light glass for Simulate, solid forest for Add (the card's main action). */
function CardButton({
  label,
  icon,
  solid = false,
  onPress,
}: {
  label: string;
  icon: React.ComponentProps<typeof SymbolView>["name"];
  solid?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const press = usePressScale(0.95);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      className="flex-1"
    >
      <Animated.View
        style={[
          press.style,
          solid && { experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)` },
        ]}
        className={`h-8 flex-row items-center justify-center gap-1 rounded-full px-1.5 ${solid ? "" : GLASS_LITE}`}
      >
        <SymbolView name={icon} size={12} weight="semibold" tintColor={solid ? colors.onBrand : colors.mark} />
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className={`font-sans-semibold text-[12px] ${solid ? "text-on-brand" : "text-heading"}`}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
