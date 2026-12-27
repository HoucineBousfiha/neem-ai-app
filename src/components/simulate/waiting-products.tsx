import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { imageKitUrl } from "@/lib/imagekit";
import type { TryProduct } from "@/lib/to-try";
import { useThemeColors } from "@/theme/colors";

const PHOTO = 52;

/** One product to see on oneself: its photo and name, Try it, and (when it was kept) a way to remove it. */
export function TryRow({ product, onTry, onRemove }: { product: TryProduct; onTry: () => void; onRemove?: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center gap-3">
      <View className="items-center justify-center overflow-hidden rounded-[12px]" style={{ width: PHOTO, height: PHOTO, backgroundColor: colors.stage }}>
        {product.imagePath ? (
          <Image source={{ uri: imageKitUrl(product.imagePath, { width: PHOTO * 3 }) }} style={{ width: PHOTO, height: PHOTO }} contentFit="cover" cachePolicy="memory-disk" accessible={false} />
        ) : (
          <SymbolView name={categoryIcon(product.icon)} size={22} weight="light" tintColor={colors.mark} />
        )}
      </View>
      <View className="flex-1">
        <Text numberOfLines={2} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] leading-[19px] text-heading">
          {product.name}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
          {product.brand}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t("seeOnMe.try")}, ${product.name}`} onPress={onTry} className={`h-10 items-center justify-center rounded-full px-4 active:opacity-70 ${GLASS_LITE}`}>
        <Text maxFontSizeMultiplier={1.2} className="text-center font-sans-semibold text-[14px] text-heading">
          {t("seeOnMe.try")}
        </Text>
      </Pressable>
      {onRemove && (
        <Pressable accessibilityRole="button" accessibilityLabel={t("seeOnMe.remove", { product: product.name })} hitSlop={8} onPress={onRemove} className="-me-1 h-9 w-7 items-center justify-center active:opacity-60">
          <SymbolView name={{ ios: "xmark", android: "close" }} size={13} weight="semibold" tintColor={colors.foregroundMuted} />
        </Pressable>
      )}
    </View>
  );
}

/** Products kept to try (PLAN.md 7.15): on the website, or here once the day's simulation was used. */
export function WaitingProducts({ products, onTry, onRemove }: { products: TryProduct[]; onTry: (slug: string) => void; onRemove: (slug: string) => void }) {
  const { t } = useTranslation();
  return (
    <GlassSurface radius={14} className="p-4">
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
        {t("seeOnMe.waiting")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
        {t("seeOnMe.waitingBody")}
      </Text>
      <View className="mt-3.5 gap-3.5">
        {products.map((product) => (
          <TryRow key={product.slug} product={product} onTry={() => onTry(product.slug)} onRemove={() => onRemove(product.slug)} />
        ))}
      </View>
    </GlassSurface>
  );
}
