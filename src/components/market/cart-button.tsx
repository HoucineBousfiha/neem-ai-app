import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { useCartCount } from "@/lib/marketplace/cart";
import { useThemeColors } from "@/theme/colors";

/**
 * The way into the cart from the shopping pages' headers (Home, Explore, a product, a shop): a round
 * glass button with the cart's item count on a small forest badge. The cart is a page of its own, out
 * of the tab bar, so this is where a shopper finds it. `plain` drops the glass, for a control sitting
 * on a glass bar already (Home's sticky search bar).
 */
export function CartButton({ plain = false, size = 44 }: { plain?: boolean; size?: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const count = useCartCount();
  const label = count === 0 ? t("market.cart.open") : count === 1 ? t("market.cart.openOne") : t("market.cart.openMany", { count });
  const open = () => router.push("/cart" as Href);

  return (
    <View>
      {plain ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          hitSlop={8}
          onPress={open}
          className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView name={{ ios: "cart", android: "shopping_cart" }} size={21} tintColor={colors.heading} />
        </Pressable>
      ) : (
        <GlassIconButton icon={{ ios: "cart", android: "shopping_cart" }} label={label} size={size} onPress={open} />
      )}
      {count > 0 && (
        <View
          pointerEvents="none"
          className="absolute -end-1 -top-1 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-canvas px-1"
          style={{ backgroundColor: colors.brand }}
        >
          <Text maxFontSizeMultiplier={1} className="font-sans-semibold text-[10px] leading-[12px] text-on-brand">
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      )}
    </View>
  );
}
