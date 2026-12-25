import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { PrimaryButton } from "@/components/welcome/primary-button";
import { selectionHaptic } from "@/lib/haptics";
import { setCartQuantity, useCartQuantity } from "@/lib/marketplace/cart";
import { MAX_QUANTITY_PER_LINE } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

/**
 * Add to cart that becomes the quantity: once the item is in, the same capsule holds − and + around
 * how many, so there is no second place to look. Its middle opens the cart.
 */
export function CartStepperButton({ offerVariantId, label, onAdd, onOpenCart }: { offerVariantId: string | undefined; label: string; onAdd: () => void; onOpenCart?: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const quantity = useCartQuantity(offerVariantId);
  if (!offerVariantId || quantity === 0) return <PrimaryButton label={label} disabled={!offerVariantId} onPress={onAdd} />;

  const change = (next: number) => {
    selectionHaptic();
    setCartQuantity(offerVariantId, next);
  };
  const full = quantity >= MAX_QUANTITY_PER_LINE;
  return (
    <View className="h-[52px] flex-row items-center rounded-full bg-brand">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={quantity === 1 ? t("market.cart.remove") : t("market.cart.decrease")}
        onPress={() => change(quantity - 1)}
        className="h-[52px] w-[52px] items-center justify-center active:opacity-60"
      >
        <SymbolView name={quantity === 1 ? { ios: "trash", android: "delete" } : { ios: "minus", android: "remove" }} size={16} weight="semibold" tintColor={colors.onBrand} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t("market.cart.quantity", { count: quantity })}. ${t("market.quickAdd.viewCart")}`}
        onPress={onOpenCart ?? (() => router.navigate("/cart" as Href))}
        className="h-[52px] flex-1 items-center justify-center active:opacity-60"
      >
        <Text numberOfLines={1} maxFontSizeMultiplier={1.15} className="text-center font-sans-semibold text-[16px] leading-[20px] text-on-brand">
          {t("market.quickAdd.inCart", { count: quantity })}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className="text-center font-sans text-[12px] leading-[15px] text-on-brand" style={{ opacity: 0.85 }}>
          {t("market.quickAdd.viewCart")}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("market.cart.increase")}
        accessibilityState={{ disabled: full }}
        disabled={full}
        onPress={() => change(quantity + 1)}
        className="h-[52px] w-[52px] items-center justify-center active:opacity-60"
      >
        <SymbolView name={{ ios: "plus", android: "add" }} size={16} weight="semibold" tintColor={colors.onBrand} style={{ opacity: full ? 0.4 : 1 }} />
      </Pressable>
    </View>
  );
}
