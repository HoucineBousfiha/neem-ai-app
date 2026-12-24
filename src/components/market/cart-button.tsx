import { type Href, router, useIsFocused } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { useCartCount } from "@/lib/marketplace/cart";
import { cartBounce, getFlights, inFlightCount, registerCartTarget, subscribeFlights } from "@/lib/marketplace/cart-flight";
import { useThemeColors } from "@/theme/colors";

/**
 * The way into the cart from the shopping pages' headers (Home, Explore, a product, a shop): a round
 * glass button with the cart's item count on a small forest badge. The cart is a page of its own, out
 * of the tab bar, so this is where a shopper finds it. `plain` drops the glass, for a control sitting
 * on a glass bar already (Home's sticky search bar). It is also where an added product lands
 * (src/components/market/cart-flight-layer.tsx): the count goes up as it lands, with a bounce.
 */
export function CartButton({ plain = false, size = 44 }: { plain?: boolean; size?: number }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  // Items still flying in are counted when they land.
  useSyncExternalStore(subscribeFlights, getFlights);
  const count = Math.max(0, useCartCount() - inFlightCount());
  // A flight aims at the cart button of the screen in view.
  const ref = useRef<View>(null);
  const focused = useIsFocused();
  useEffect(() => (focused ? registerCartTarget(ref) : undefined), [focused]);
  const bounce = useAnimatedStyle(() => {
    const b = cartBounce.get();
    return { transform: [{ scale: 1 + b * 0.22 }, { rotate: `${b * -8}deg` }] };
  });
  const label = count === 0 ? t("market.cart.open") : count === 1 ? t("market.cart.openOne") : t("market.cart.openMany", { count });
  const open = () => router.push("/cart" as Href);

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
          style={{ backgroundColor: colors.brand }}
        >
          <Text maxFontSizeMultiplier={1} className="font-sans-semibold text-[10px] leading-[12px] text-on-brand">
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      )}
    </Animated.View>
  );
}
