import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { registerCartTarget } from "@/lib/marketplace/cart-flight";

/** Cart is the fourth of the five tabs, in every language (the bar itself runs the other way in Arabic). */
const CART_CENTRE = 3.5 / 5;
const SIZE = 40;
/** The bar's own height above the bottom safe area, and how far iOS's floating bar sits from the edges. */
const BAR = Platform.OS === "ios" ? 50 : 56;
const SIDE = Platform.OS === "ios" ? 24 : 0;

/** Marks where the Cart tab is, so a product added on a tab flies to it (cart-flight.ts). Draws nothing. */
export function CartTabTarget() {
  const ref = useRef<View>(null);
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  useEffect(() => (focused ? registerCartTarget(ref) : undefined), [focused]);
  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="none"
      className="absolute"
      style={{
        width: SIZE,
        height: SIZE,
        start: SIDE + (width - SIDE * 2) * CART_CENTRE - SIZE / 2,
        // iOS's bar reaches into the home indicator's space.
        bottom: Platform.OS === "ios" ? 28 : insets.bottom + (BAR - SIZE) / 2,
      }}
    />
  );
}
