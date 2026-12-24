import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { Skeleton } from "@/components/skeleton/skeleton";
import { imageKitUrl } from "@/lib/imagekit";
import { type ListingCard, shopInitials } from "@/lib/marketplace/catalog";
import { formatMad, isMarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

import { categoryIcon } from "./category-icon";

/**
 * A listing as in design/Home-page-new-vision.png: photo with the favourite heart and the
 * "AI Simulate" badge, name, brand, the shop with the best offer, its price, then Simulate and Add.
 * Light glass, since many sit side by side. Without a photo the product's category icon stands on a
 * studio backdrop. The photo and the text open the product page.
 */
export function ProductCard({
  product,
  width,
  favourite,
  added,
  onOpen,
  onFavourite,
  onSimulate,
  onAdd,
  hideShop = false,
}: {
  product: ListingCard;
  width: number;
  favourite: boolean;
  added: boolean;
  onOpen: () => void;
  onFavourite: () => void;
  onSimulate: (slug: string) => void;
  onAdd: () => void;
  /** On the shop's own page, where every card would repeat its name. */
  hideShop?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const discount = product.compareAtPrice ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
  const photoHeight = width * 0.74;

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
      {/* The photo opens the product page too (the text below is the accessible link). */}
      <Pressable
        accessible={false}
        onPress={onOpen}
        style={{
          height: photoHeight,
          experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.stage} 0%, ${colors.stageDeep} 100%)`,
        }}
        className="items-center justify-center"
      >
        {product.imagePath ? (
          <Image source={{ uri: imageKitUrl(product.imagePath, { width }) }} style={{ width, height: photoHeight }} contentFit="contain" accessible={false} />
        ) : (
          <>
            {/* A stone pedestal under the product, like the shop photos in the design. */}
            <View className="absolute bottom-[14%] h-[18px] w-[46%] rounded-[50%]" style={{ backgroundColor: colors.stageDeep }} />
            <SymbolView name={categoryIcon(product.icon)} size={width * 0.24} weight="light" tintColor={colors.mark} />
          </>
        )}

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
      </Pressable>

      <View className="px-3 pb-3 pt-2.5">
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t("market.card.open", { name: product.name, brand: product.brand, price: formatMad(product.price, locale), shop: product.shop.name })}
          onPress={onOpen}
        >
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
          {product.name}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
          {product.brand}
        </Text>
        {!hideShop && (
        <View className="mt-1.5 flex-row items-center gap-1.5">
          <View className="h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: colors.marketSoftButton }}>
            <Text maxFontSizeMultiplier={1} className="font-sans-semibold text-[7px] text-heading">
              {shopInitials(product.shop.name)}
            </Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans text-[13px] text-foreground">
            {product.shop.name}
          </Text>
        </View>
        )}
        <View className="mt-1.5 flex-row items-baseline gap-1.5">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] text-heading">
            {formatMad(product.price, locale)}
          </Text>
          {product.compareAtPrice ? (
            <Text maxFontSizeMultiplier={1.1} className="font-sans text-[12px] text-foreground-subtle line-through">
              {formatMad(product.compareAtPrice, locale)}
            </Text>
          ) : null}
        </View>
        </Pressable>

        {/* Simulate keeps its word and the room; Add is a round cart at the end (a checkmark once added). */}
        <View className="mt-2.5 flex-row items-center gap-2">
          {product.simulatable ? (
            <>
              <CardButton label={t("market.card.simulate")} icon={{ ios: "sparkles", android: "auto_awesome" }} onPress={() => onSimulate(product.slug)} />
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

const ROW_PHOTO = 112;

/**
 * The same listing as a row, for Explore's list view: the photo at the start, then name, brand, shop
 * and price, with the heart on the photo and Simulate and Add as round buttons at the end. Denser
 * than the card, to compare many products at a glance.
 */
export function ProductRow({
  product,
  favourite,
  added,
  onOpen,
  onFavourite,
  onSimulate,
  onAdd,
}: {
  product: ListingCard;
  favourite: boolean;
  added: boolean;
  onOpen: () => void;
  onFavourite: () => void;
  onSimulate: (slug: string) => void;
  onAdd: () => void;
}) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const locale = isMarketLocale(i18n.language) ? i18n.language : "en";
  const discount = product.compareAtPrice ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;

  return (
    <View
      style={{
        backgroundColor: colors.marketCard,
        borderColor: colors.marketCardEdge,
        boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 18, spreadDistance: -8, color: colors.glassShadow }],
      }}
      className="flex-row overflow-hidden rounded-[18px] border"
    >
      <Pressable
        accessible={false}
        onPress={onOpen}
        style={{
          width: ROW_PHOTO,
          minHeight: ROW_PHOTO,
          experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.stage} 0%, ${colors.stageDeep} 100%)`,
        }}
        className="items-center justify-center"
      >
        {product.imagePath ? (
          <Image source={{ uri: imageKitUrl(product.imagePath, { width: ROW_PHOTO }) }} style={{ width: ROW_PHOTO, height: ROW_PHOTO }} contentFit="contain" accessible={false} />
        ) : (
          <SymbolView name={categoryIcon(product.icon)} size={34} weight="light" tintColor={colors.mark} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favourite ? t("market.card.unfavourite") : t("market.card.favourite")}
          accessibilityState={{ selected: favourite }}
          hitSlop={10}
          onPress={onFavourite}
          className="absolute start-2 top-2"
        >
          <SymbolView
            name={favourite ? { ios: "heart.fill", android: "favorite" } : { ios: "heart", android: "favorite_border" }}
            size={19}
            tintColor={favourite ? colors.danger : colors.heading}
          />
        </Pressable>
        {discount > 0 ? (
          <View className="absolute bottom-2 start-2 rounded-full px-1.5 py-0.5" style={{ backgroundColor: colors.danger }}>
            <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[10px] text-white">
              −{discount}%
            </Text>
          </View>
        ) : null}
      </Pressable>

      <View className="flex-1 flex-row items-end gap-2 px-3 py-2.5">
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t("market.card.open", { name: product.name, brand: product.brand, price: formatMad(product.price, locale), shop: product.shop.name })}
          onPress={onOpen}
          className="flex-1 self-stretch"
        >
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
            {product.name}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[12px] text-foreground-muted">
            {product.brand} · {product.shop.name}
          </Text>
          {product.simulatable ? (
            <View className="mt-1.5 flex-row items-center gap-1 self-start rounded-full px-2 py-[3px]" style={{ backgroundColor: colors.marketBadge }}>
              <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={10} weight="semibold" tintColor={colors.heading} />
              <Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[10px] text-heading">
                {t("market.card.aiSimulate")}
              </Text>
            </View>
          ) : null}
          <View className="mt-auto flex-row items-baseline gap-1.5 pt-1.5">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
              {formatMad(product.price, locale)}
            </Text>
            {product.compareAtPrice ? (
              <Text maxFontSizeMultiplier={1.1} className="font-sans text-[11px] text-foreground-subtle line-through">
                {formatMad(product.compareAtPrice, locale)}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <View className="flex-row gap-1.5">
          {product.simulatable && <CardButton iconOnly label={t("market.card.simulate")} icon={{ ios: "sparkles", android: "auto_awesome" }} onPress={() => onSimulate(product.slug)} />}
          <CardButton
            solid
            iconOnly
            label={added ? t("market.card.added") : t("market.card.add")}
            icon={added ? { ios: "checkmark", android: "check" } : { ios: "cart.badge.plus", android: "add_shopping_cart" }}
            onPress={onAdd}
          />
        </View>
      </View>
    </View>
  );
}

export function ProductRowSkeleton() {
  const colors = useThemeColors();
  return (
    <View style={{ backgroundColor: colors.marketCard, borderColor: colors.marketCardEdge }} className="flex-row overflow-hidden rounded-[18px] border">
      <Skeleton width={ROW_PHOTO} height={ROW_PHOTO} radius={0} />
      <View className="flex-1 gap-2 px-3 py-3">
        <Skeleton height={14} width="80%" />
        <Skeleton height={11} width="55%" />
        <Skeleton height={16} width="35%" className="mt-auto" />
      </View>
    </View>
  );
}

/** The card's outline while listings load (inside a SkeletonGroup). */
export function ProductCardSkeleton({ width }: { width: number }) {
  const colors = useThemeColors();
  return (
    <View style={{ width, backgroundColor: colors.marketCard, borderColor: colors.marketCardEdge }} className="overflow-hidden rounded-[18px] border">
      <Skeleton height={width * 0.74} radius={0} />
      <View className="gap-2 px-3 pb-3 pt-3">
        <Skeleton height={14} width="85%" />
        <Skeleton height={11} width="50%" />
        <Skeleton height={16} width="40%" />
        <Skeleton height={36} radius={18} className="mt-1" />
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
