import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { type ReadyProduct, setUpHref } from "@/lib/routine-ready";
import { useThemeColors } from "@/theme/colors";

import { ProductThumb } from "./product-thumb";

const FACE_HEIGHT = 168;
/** More than this is a list, and My routine has it. */
const OTHERS = 3;

/**
 * A delivered product, invited into the routine (PLAN.md 7.15): today is its day 0. When it was
 * simulated before buying, the face it was seen on comes back, from day 0 to day 90: that is what
 * the routine is for. Other products delivered wait under it, each with its own Add.
 */
export function ReadyCard({ products, onLater }: { products: readonly ReadyProduct[]; onLater?: () => void }) {
  const { t } = useTranslation();
  const [first, ...others] = products;
  if (!first) return null;
  return (
    <GlassSurface radius={16} className="p-4">
      <View className="flex-row items-center gap-3.5">
        <ProductThumb imagePath={first.imagePath} size={60} radius={14} />
        <View className="flex-1">
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[18px] leading-[23px] text-heading">
            {t("routineReady.readyTitle")}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
            {t("routineReady.readyBody", { product: first.name })}
          </Text>
        </View>
      </View>

      {first.seen && (
        <View className="mt-4">
          <Text maxFontSizeMultiplier={1.2} className="mb-2 text-left font-sans-medium text-[13px] text-foreground-muted">
            {t("routineReady.saw")}
          </Text>
          <View className="flex-row gap-2">
            <Face url={first.seen.day0} label={t("routineReady.day0")} />
            <Face url={first.seen.day90} label={t("routineReady.day90")} />
          </View>
        </View>
      )}

      <View className="mt-4">
        <PrimaryButton label={t("routineReady.add")} onPress={() => router.push(setUpHref(first))} />
      </View>
      {onLater && (
        <Pressable accessibilityRole="button" hitSlop={6} onPress={onLater} className="mt-1.5 h-10 items-center justify-center active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-medium text-[15px] text-foreground-muted">
            {t("routineReady.later")}
          </Text>
        </Pressable>
      )}

      {others.slice(0, OTHERS).map((product) => (
        <View key={product.productId} className="mt-3.5 flex-row items-center gap-3">
          <ProductThumb imagePath={product.imagePath} size={44} radius={12} />
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-medium text-[15px] leading-[20px] text-heading">
            {product.name}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("routineReady.addAnother", { product: product.name })}
            hitSlop={6}
            onPress={() => router.push(setUpHref(product))}
            className={`h-9 items-center justify-center rounded-full px-4 active:opacity-70 ${GLASS_LITE}`}
          >
            <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[14px] text-heading">
              {t("routineReady.addShort")}
            </Text>
          </Pressable>
        </View>
      ))}
    </GlassSurface>
  );
}

/** The face as it was seen, with its day over it. */
function Face({ url, label }: { url: string; label: string }) {
  const colors = useThemeColors();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} className="flex-1 overflow-hidden rounded-[14px]" style={{ height: FACE_HEIGHT, backgroundColor: colors.stage }}>
      <Image source={{ uri: url, cacheKey: url.split("?")[0] }} style={{ flex: 1 }} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" accessible={false} />
      <View className="absolute bottom-2 start-2 rounded-full bg-canvas px-2.5 py-1">
        <Text maxFontSizeMultiplier={1.1} className="text-left font-sans-semibold text-[12px] text-heading">
          {label}
        </Text>
      </View>
    </View>
  );
}
