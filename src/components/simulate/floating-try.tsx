import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from "react-native-reanimated";

import { Image } from "@/components/app-image";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { imageKitUrl } from "@/lib/imagekit";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { useStartSimulation } from "@/lib/start-simulation";
import type { TryProduct } from "@/lib/to-try";
import { useThemeColors } from "@/theme/colors";
import { EASE_OUT } from "@/theme/motion";

const HEIGHT = 68;
const PHOTO = 48;
/** Room the page leaves at its end, so its last row scrolls clear of the card. */
export const FLOATING_TRY_SPACE = HEIGHT + 8;

/**
 * The product to show in the floating card: the last one kept, unless the card was closed since.
 * Closing only hides the card (the product stays under Simulate); the next product kept shows it again.
 */
export function useFloatingTry<T extends TryProduct & { keptAt: string }>(products: T[]) {
  const [closed, setClosed] = useState(() => readPreferences().waitingClosed ?? "");
  const newest = products[0];
  const product = newest && newest.keptAt > closed ? newest : null;
  const close = () => {
    if (!product) return;
    setClosed(product.keptAt);
    writePreferences({ waitingClosed: product.keptAt });
  };
  return { product, close };
}

/**
 * On Home, just above the tab bar: the product sent from the website (or kept for today), one tap
 * from being seen on oneself, so nobody has to look for it (PLAN.md 7.15). The rest of the card
 * opens Simulate, where all of them wait.
 */
export function FloatingTry({ product, count, bottom, onClose }: { product: TryProduct | null; count: number; bottom: number; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduce = useReducedMotion();
  const startSimulation = useStartSimulation();
  const enter = FadeInDown.duration(220)
    .easing(EASE_OUT)
    .withInitialValues({ opacity: 1, transform: [{ translateY: bottom + HEIGHT }] });
  return (
    <View pointerEvents="box-none" className="absolute end-0 start-0 px-3" style={{ bottom }}>
      {product && (
        <Animated.View entering={reduce ? undefined : enter} exiting={reduce ? undefined : FadeOutDown.duration(140)}>
          <GlassSurface radius={18} elevated={false} className="flex-row items-center gap-2 pe-1 ps-2.5" style={{ minHeight: HEIGHT, boxShadow: `0px 6px 20px ${colors.shadow}` }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t("seeOnMe.waiting")}: ${product.name}`} onPress={() => router.navigate("/simulate" as Href)} className="flex-1 flex-row items-center gap-3 py-2 active:opacity-70">
              <View className="items-center justify-center overflow-hidden rounded-[12px]" style={{ width: PHOTO, height: PHOTO, backgroundColor: colors.stage }}>
                {product.imagePath ? (
                  <Image source={{ uri: imageKitUrl(product.imagePath, { width: PHOTO * 3 }) }} style={{ width: PHOTO, height: PHOTO }} contentFit="cover" cachePolicy="memory-disk" accessible={false} />
                ) : (
                  <SymbolView name={categoryIcon(product.icon)} size={22} weight="light" tintColor={colors.mark} />
                )}
              </View>
              <View className="flex-1">
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} className="text-left font-sans-medium text-[12.5px] leading-[17px] text-mark">
                  {count > 1 ? t("seeOnMe.waitingCount", { count }) : t("seeOnMe.waiting")}
                </Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                  {product.name}
                </Text>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t("seeOnMe.try")}, ${product.name}`}
              onPress={() => startSimulation(product.slug)}
              className="h-11 items-center justify-center rounded-full px-5 active:opacity-80"
              style={{ backgroundColor: colors.brand }}
            >
              <Text maxFontSizeMultiplier={1.15} className="text-center font-sans-semibold text-[15px] text-on-brand">
                {t("seeOnMe.try")}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t("seeOnMe.hide")} onPress={onClose} className="h-11 w-10 items-center justify-center active:opacity-60">
              <SymbolView name={{ ios: "xmark", android: "close" }} size={13} weight="semibold" tintColor={colors.foregroundMuted} />
            </Pressable>
          </GlassSurface>
        </Animated.View>
      )}
    </View>
  );
}
