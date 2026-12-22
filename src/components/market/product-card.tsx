import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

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
  rating?: number;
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
      style={{
        width,
        backgroundColor: colors.marketCard,
        borderColor: colors.marketCardEdge,
        boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 18, spreadDistance: -8, color: colors.glassShadow }],
      }}
      className="overflow-hidden rounded-[18px] border"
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
          hitSlop={10}
          onPress={onFavourite}
          className="absolute start-3 top-3"
        >
          <SymbolView
            name={favourite ? { ios: "heart.fill", android: "favorite" } : { ios: "heart", android: "favorite_border" }}
            size={22}
            weight="regular"
            tintColor={favourite ? colors.danger : colors.heading}
          />
        </Pressable>

        {product.simulatable ? (
          <View className="absolute end-2.5 top-2.5 flex-row items-center gap-1 rounded-full px-2 py-[5px]" style={{ backgroundColor: colors.marketBadge }}>
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={11} weight="semibold" tintColor={colors.heading} />
            <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[11px] text-heading">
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

      <View className="px-3 pb-3 pt-2.5">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
          {product.name}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
          {product.brand}
        </Text>
        <View className="mt-1.5 flex-row items-center gap-1.5">
          <View className="h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketSoftButton }}>
            <Text maxFontSizeMultiplier={1} className="font-sans-semibold text-[7px] text-heading">
              {product.shop.initials}
            </Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[13px] text-foreground">
            {product.shop.name}
          </Text>
        </View>
        <View className="mt-1.5 flex-row items-baseline gap-1.5">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] text-heading">
            {formatMad(product.price, locale)}
          </Text>
          {product.wasPrice ? (
            <Text maxFontSizeMultiplier={1.1} className="font-sans text-[12px] text-foreground-subtle line-through">
              {formatMad(product.wasPrice, locale)}
            </Text>
          ) : null}
        </View>

        {/* Simulate keeps its word and the room; Add is a round cart at the end (a checkmark once added). */}
        <View className="mt-2.5 flex-row items-center gap-2">
          {product.simulatable ? (
            <>
              <CardButton label={t("market.card.simulate")} icon={{ ios: "sparkles", android: "auto_awesome" }} onPress={onSimulate} />
              <CardButton
                solid
                iconOnly
                label={added ? t("market.card.added") : t("market.card.add")}
                icon={added ? { ios: "checkmark", android: "check" } : { ios: "cart.badge.plus", android: "add_shopping_cart" }}
                onPress={onAdd}
              />
            </>
          ) : (
            <CardButton
              solid
              label={added ? t("market.card.added") : t("market.card.addToCart")}
              icon={added ? { ios: "checkmark", android: "check" } : { ios: "cart", android: "shopping_cart" }}
              onPress={onAdd}
            />
          )}
        </View>
      </View>
    </View>
  );
}

/**
 * A capsule inside a card: soft beige for Simulate, solid forest for Add (the card's main action).
 * `iconOnly` makes a round button the size of the capsule's height, for Add next to Simulate.
 */
function CardButton({
  label,
  icon,
  solid = false,
  iconOnly = false,
  onPress,
}: {
  label: string;
  icon: React.ComponentProps<typeof SymbolView>["name"];
  solid?: boolean;
  iconOnly?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const press = usePressScale(0.94);
  const ink = solid ? colors.onBrand : colors.heading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={iconOnly ? 4 : 0}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      className={iconOnly ? undefined : "flex-1"}
    >
      <Animated.View
        style={[press.style, { backgroundColor: solid ? colors.marketAdd : colors.marketSoftButton }]}
        className={`h-9 flex-row items-center justify-center rounded-full ${iconOnly ? "w-9" : "gap-1.5 px-3"}`}
      >
        <SymbolView name={icon} size={iconOnly ? 15 : 13} weight="medium" tintColor={ink} />
        {iconOnly ? null : (
          <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className={`font-sans-medium text-[13px] ${solid ? "text-on-brand" : "text-heading"}`}>
            {label}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}
