import { router, useIsFocused } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { useShownCartCount } from "@/lib/marketplace/cart-flight-count";
import { cartBounce, registerCartTarget } from "@/lib/marketplace/cart-flight";
import { useThemeColors } from "@/theme/colors";

/**
 * The way into the cart from pages opened over the tabs (a product, a shop, the favorites), with the
 * cart's item count. On the tabs themselves the Cart tab does this. `plain` drops the round backing,
 * for a page's own header. It is also where an added product lands
 * (src/components/market/cart-flight-layer.tsx): the count goes up as it lands, with a bounce.
 */
export function CartButton({ plain = false, size = 44 }: { plain?: boolean; size?: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const count = useShownCartCount();
  // A flight aims at the cart button of the screen in view.
  const ref = useRef<View>(null);
  const focused = useIsFocused();
  useEffect(() => (focused ? registerCartTarget(ref) : undefined), [focused]);
  const bounce = useAnimatedStyle(() => {
    const b = cartBounce.get();
    return { transform: [{ scale: 1 + b * 0.22 }, { rotate: `${b * -8}deg` }] };
  });
  const label = count === 0 ? t("market.cart.open") : count === 1 ? t("market.cart.openOne") : t("market.cart.openMany", { count });
  const open = () => router.push("/cart");

  return (
    <Animated.View ref={ref} collapsable={false} style={bounce}>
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
          style={{ backgroundColor: colors.danger }}
        >
          <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[10px] leading-[12px] text-white">
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      )}
    </Animated.View>
  );
}
