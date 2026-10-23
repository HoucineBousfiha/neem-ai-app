import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useThemeColors } from "@/theme/colors";

/**
 * "About this simulation", from the info button on the simulation: what the preview is based on
 * and that it isn't medical advice, the product simulated (the photo the user took, its name and
 * brand) and, once the simulation exists, a way to report a problem with it. Drawn like the app's
 * other sheets; tapping outside closes it.
 */
export function AboutSheet({
  title,
  body,
  product,
  onClose,
  onReport,
}: {
  /** Another screen's own heading and text (the comparison's); the simulation's by default. */
  title?: string;
  body?: string;
  product?: { name: string | null; brand: string | null; imageUrl: string } | null;
  onClose: () => void;
  onReport?: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  // Android back closes the sheet, not the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 50 }} accessibilityViewIsModal>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(200)}
        exiting={reduceMotion ? undefined : FadeOut.duration(180)}
        style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
      >
        <Pressable accessibilityRole="button" accessibilityLabel={t("simulation.ok")} style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
      >
        <View
          className="items-center rounded-[30px] border border-glass-edge/80 px-6 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-5 h-1.5 w-10 rounded-full bg-foreground-subtle/40" />

          <View className="h-12 w-12 items-center justify-center rounded-full bg-accent/25 dark:bg-accent/40">
            <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={22} tintColor={colors.mark} />
          </View>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            className="mt-4 text-center font-display text-[24px] leading-[30px] text-heading"
          >
            {title ?? t("simulation.about")}
          </Text>
          {product && <ProductRow product={product} />}
          <Text maxFontSizeMultiplier={1.3} className={`${product ? "mt-4" : "mt-2"} text-center font-sans text-[15px] leading-[22px] text-foreground-muted`}>
            {body ?? t("simulation.aboutBody")}
          </Text>

          <View className="mt-6 self-stretch">
            <PrimaryButton label={t("simulation.ok")} onPress={onClose} />
          </View>
          {onReport && (
            <Pressable accessibilityRole="button" onPress={onReport} hitSlop={6} className="mt-2 h-11 flex-row items-center justify-center gap-2">
              {({ pressed }) => (
                <>
                  <SymbolView name={{ ios: "flag", android: "flag" }} size={14} tintColor={colors.foregroundMuted} style={{ opacity: pressed ? 0.5 : 1 }} />
                  <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[14px] text-foreground-muted" style={{ opacity: pressed ? 0.5 : 1 }}>
                    {t("simulation.reportProblem")}
                  </Text>
                </>
              )}
            </Pressable>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

const PHOTO = 56;

/** The product this simulation is about: the user's own photo of it, its name and brand. */
function ProductRow({ product }: { product: { name: string | null; brand: string | null; imageUrl: string } }) {
  const { t } = useTranslation();
  const title = product.name ?? product.brand ?? t("history.latestName");
  return (
    <View
      accessible
      accessibilityLabel={t("simulation.productA11y", { product: [title, product.name ? product.brand : null].filter(Boolean).join(", ") })}
      className="mt-4 flex-row items-center gap-3.5 self-stretch rounded-[22px] bg-accent/15 p-3 dark:bg-accent/20"
    >
      <View className={`overflow-hidden rounded-[16px] ${GLASS_LITE}`} style={{ width: PHOTO, height: PHOTO }}>
        <Image
          // Signed URL that changes daily: cached under its stable file path.
          source={{ uri: product.imageUrl, cacheKey: product.imageUrl.split("?")[0] }}
          style={{ width: PHOTO, height: PHOTO }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={200}
        />
      </View>
      <View className="flex-1">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[11px] uppercase tracking-[0.6px] text-foreground-muted">
          {t("simulation.productLabel")}
        </Text>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="mt-0.5 text-left font-display text-[17px] leading-[22px] text-heading">
          {title}
        </Text>
        {product.brand && product.name && (
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
            {product.brand}
          </Text>
        )}
      </View>
    </View>
  );
}
