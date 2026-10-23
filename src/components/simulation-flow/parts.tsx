import { Image } from "@/components/app-image";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { ProductThumb } from "@/components/routine/product-thumb";
import { categoryName } from "@/components/routine/routine-text";
import { brandLogo, UNKNOWN_BRAND_LOGO } from "@/lib/brand-logos";
import type { ProductExtraction } from "@/lib/product-analysis";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

/** Section heading inside a step (e.g. "Key ingredients"). */
export function SectionTitle({ children, className = "mt-6" }: { children: ReactNode; className?: string }) {
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={1.3}
      className={`${className} text-left font-sans-semibold text-[19px] leading-[26px] text-heading`}
    >
      {children}
    </Text>
  );
}

/** Secondary action: a frosted glass capsule (the primary action stays the forest button). */
export function SecondaryButton({
  label,
  onPress,
  icon,
  disabled,
}: {
  label: string;
  onPress: () => void;
  icon?: SymbolViewProps["name"];
  disabled?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View
          className={`h-[50px] flex-row items-center justify-center gap-2 rounded-full px-5 ${GLASS_LITE}`}
          style={{ opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }}
        >
          {icon && <SymbolView name={icon} size={17} tintColor={colors.mark} />}
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className="font-sans-medium text-[17px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** Small pill: "Verified" (sage) or a muted note such as "Not verified". */
export function StatusPill({ label, tone }: { label: string; tone: "verified" | "muted" | "good" }) {
  const colors = useThemeColors();
  const verified = tone !== "muted";
  return (
    <View
      className={`flex-row items-center gap-1 self-start rounded-full px-2.5 py-1 ${
        verified ? "bg-highlight dark:bg-highlight" : GLASS_LITE
      }`}
    >
      <SymbolView
        name={verified ? { ios: "checkmark", android: "check" } : { ios: "info.circle", android: "info" }}
        size={11}
        weight="semibold"
        tintColor={verified ? colors.mark : colors.foregroundMuted}
      />
      <Text maxFontSizeMultiplier={1.3} className={`font-sans-medium text-[12px] ${verified ? "text-mark" : "text-foreground-muted"}`}>
        {label}
      </Text>
    </View>
  );
}

/** "Face Cleanser · 236 ml": the category in the app language and the printed size. */
export function productLine(product: Pick<ProductExtraction, "category" | "size">, t: ReturnType<typeof useTranslation>["t"]) {
  return [product.category && categoryName(product.category, t), product.size].filter(Boolean).join(" · ");
}

/**
 * Small brand logo above the product name, standing in for the brand's name (read out by screen
 * readers); the unknown-brand bottle when it isn't one we have. Tinted to the heading color.
 */
function BrandLogo({ brand }: { brand: string | null }) {
  const colors = useThemeColors();
  const { slug, aspect } = brandLogo(brand);
  const known = slug !== UNKNOWN_BRAND_LOGO.slug;
  // A logo fits a 20pt-tall, 64pt-wide box; the bottle is a small 14pt mark beside the brand's name.
  const width = known ? Math.min(64, 20 * aspect) : 14 * aspect;
  return (
    <Image
      source={remoteImages.brandLogo(slug, width)}
      style={{ width, height: width / aspect }}
      contentFit="contain"
      tintColor={colors.heading}
      cachePolicy="memory-disk"
      accessible={known}
      accessibilityLabel={known ? (brand ?? undefined) : undefined}
      accessibilityRole={known ? "image" : undefined}
    />
  );
}

/** The product as read: photo, brand logo and name, product name, category and size, and a badge. */
export function ProductCard({
  photoUri,
  product,
  badge,
  placeholder,
  loading = false,
}: {
  photoUri: string | null;
  product: Pick<ProductExtraction, "brand" | "name" | "category" | "size"> | null;
  badge?: ReactNode;
  /** Shown instead of the name while the label is read (with placeholder bars) or when nothing was read. */
  placeholder?: string;
  /** True while the label is being read: placeholder bars stand in for the name. */
  loading?: boolean;
}) {
  const { t } = useTranslation();
  const line = product ? productLine(product, t) : "";
  return (
    <GlassSurface radius={24} className="flex-row items-center gap-4 px-4 py-4">
      <ProductThumb imagePath={null} photoUri={photoUri} size={76} radius={18} />
      <View className="flex-1">
        {product ? (
          <>
            {/* A known brand shows as its logo alone; an unknown one as the bottle beside its name. */}
            <View className="flex-row items-center gap-1.5">
              <BrandLogo brand={product.brand} />
              {product.brand && brandLogo(product.brand).slug === UNKNOWN_BRAND_LOGO.slug && (
                <Text
                  maxFontSizeMultiplier={1.2}
                  numberOfLines={1}
                  className="flex-shrink text-left font-sans-medium text-[13px] tracking-[0.3px] text-foreground-muted"
                >
                  {product.brand}
                </Text>
              )}
            </View>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-display text-[19px] leading-[24px] text-heading">
              {product.name ?? t("productAnalysis.unnamedProduct")}
            </Text>
            {line !== "" && (
              <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                {line}
              </Text>
            )}
          </>
        ) : (
          <>
            {loading && (
              <>
                <View className="h-[14px] w-1/3 rounded-full bg-surface-muted" />
                <View className="mt-2 h-[18px] w-3/4 rounded-full bg-surface-muted" />
              </>
            )}
            {placeholder && (
              <Text maxFontSizeMultiplier={1.3} className={`${loading ? "mt-2" : ""} text-left font-sans text-[14px] text-foreground-muted`}>
                {placeholder}
              </Text>
            )}
          </>
        )}
        {badge && <View className="mt-2">{badge}</View>}
      </View>
    </GlassSurface>
  );
}

/**
 * "Report a problem with this…": the quiet flag link under AI-generated content (a simulation, a
 * skin profile, a product analysis, a relevance result), opening Report a problem about it.
 */
export function ReportLink({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} className="mt-2 h-11 flex-row items-center justify-center gap-2 self-center px-3">
      {({ pressed }) => (
        <>
          <SymbolView name={{ ios: "flag", android: "flag" }} size={13} tintColor={colors.foregroundMuted} style={{ opacity: pressed ? 0.5 : 1 }} />
          <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[13px] text-foreground-muted" style={{ opacity: pressed ? 0.5 : 1 }}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}
