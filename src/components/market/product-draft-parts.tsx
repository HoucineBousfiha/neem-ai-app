import { type Href, router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Image } from "@/components/app-image";
import { GlassSurface } from "@/components/glass/glass-surface";
import { PulseDots, Skeleton, SkeletonGroup } from "@/components/skeleton/skeleton";
import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { type CatalogMatches, offerHref } from "@/lib/marketplace/my-products";
import type { PhotoReading } from "@/lib/marketplace/product-draft";
import { formatMad, type MarketLocale } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { ProductThumb } from "./listing-parts";

// The AI Product Studio's pieces in the new-product flow (PLAN.md 7.6): the wait while Neem reads the
// photos, the catalog products it may be, what is left to confirm, and the page as buyers will see it.

const hairline = { height: StyleSheet.hairlineWidth };

/** Catalog products to pick from; one the shop already sells opens its offer. */
export function CatalogMatchList({ products, onPick }: { products: CatalogMatches["products"]; onPick: (slug: string) => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface radius={16} className="overflow-hidden">
      {products.map((product, i) => (
        <View key={product.slug}>
          {i > 0 && <View className="mx-4 bg-border" style={hairline} />}
          <Pressable
            accessibilityRole="button"
            onPress={() => (product.listed ? router.replace(offerHref(product.slug)) : onPick(product.slug))}
            className="flex-row items-center gap-3.5 px-3.5 py-3 active:opacity-70"
          >
            <ProductThumb imagePath={product.imagePath} icon={product.icon} size={54} />
            <View className="flex-1">
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left font-sans text-[12px] text-foreground-muted">
                {product.brand}
              </Text>
              <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-left font-sans-semibold text-[15px] leading-[20px] text-heading">
                {product.name}
              </Text>
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-left font-sans text-[12px]" style={{ color: product.listed ? colors.mark : colors.foregroundMuted }}>
                {product.listed ? t("market.listing.alreadyListed") : product.inReview ? t("market.listing.state.in_review") : product.sizes.join(" · ")}
              </Text>
            </View>
            <SymbolView
              name={{ ios: "chevron.right", android: "chevron_right" }}
              size={12}
              weight="semibold"
              tintColor={colors.foregroundSubtle}
              style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
            />
          </Pressable>
        </View>
      ))}
    </GlassSurface>
  );
}

/** The wait, where its result will show: the photos being read, and the fields to come. */
export function ReadingPhotos({ photos }: { photos: ProductPhoto[] }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <>
      <GlassSurface radius={16} className="p-4">
        <View className="flex-row gap-2">
          {photos.slice(0, 5).map((photo) => (
            <Image key={photo.uri} source={{ uri: photo.uri }} style={{ width: 52, height: 52, borderRadius: 12 }} contentFit="cover" accessible={false} />
          ))}
        </View>
        <View accessibilityLiveRegion="polite" className="mt-4 flex-row items-center gap-2.5">
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[16px] text-heading">
            {t("market.newProduct.draft.reading")}
          </Text>
          <PulseDots color={colors.mark} />
        </View>
        <Text maxFontSizeMultiplier={1.3} className="mt-1 text-left font-sans text-[14px] leading-[20px] text-foreground-muted">
          {t("market.newProduct.draft.readingBody")}
        </Text>
      </GlassSurface>
      <SkeletonGroup label={t("market.newProduct.draft.reading")} className="mt-4 gap-4">
        <Skeleton height={50} radius={16} />
        <Skeleton height={50} radius={16} />
        <Skeleton height={96} radius={16} />
      </SkeletonGroup>
    </>
  );
}

export function MatchesFound({ products }: { products: CatalogMatches["products"] }) {
  return <CatalogMatchList products={products} onPick={(slug) => router.replace({ pathname: "/my-shop/products/add", params: { slug } } as unknown as Href)} />;
}

/** One line above the fields on how the reading went; nothing when the seller fills it in alone. */
export function ReadingNote({ reading }: { reading: PhotoReading }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  if (reading.status !== "done" && reading.status !== "failed") return null;
  const draft = reading.status === "done" ? reading.answer.draft : null;
  const good = draft?.status === "read";
  const text = !draft
    ? t(`market.newProduct.draft.${reading.status === "failed" ? reading.reason : "failed"}`)
    : draft.status === "read"
      ? t(draft.values.brandName && draft.values.name && draft.values.categoryId ? "market.newProduct.draft.filled" : "market.newProduct.draft.partial")
      : t(draft.status === "unreadable" ? "market.newProduct.draft.unreadable" : "market.newProduct.draft.notSkincare");
  return (
    <View accessibilityLiveRegion="polite" className="mb-4 flex-row gap-3 px-1">
      <SymbolView
        name={good ? { ios: "text.viewfinder", android: "document_scanner" } : { ios: "exclamationmark.circle", android: "error" }}
        size={17}
        tintColor={good ? colors.mark : colors.warning}
        style={{ marginTop: 1 }}
      />
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[14px] leading-[20px] text-foreground">
        {text}
      </Text>
    </View>
  );
}

/** Under a field Neem isn't sure of: the seller confirms it, or corrects it above. */
export function ToConfirm({ field, onConfirm, missed }: { field: string; onConfirm: () => void; missed: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <View className="mt-2 flex-row items-center gap-2.5 rounded-2xl border py-2 pe-2 ps-3" style={{ borderColor: missed ? colors.danger : colors.warning }}>
      <SymbolView name={{ ios: "exclamationmark.circle", android: "error" }} size={16} tintColor={colors.warning} />
      <Text maxFontSizeMultiplier={1.3} className="flex-1 text-left font-sans text-[13px] leading-[18px] text-foreground">
        {t("market.newProduct.draft.check")}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${field}: ${t("market.newProduct.draft.confirm")}`}
        hitSlop={6}
        onPress={onConfirm}
        className="h-9 justify-center rounded-full border border-border bg-surface-muted/90 px-3.5 active:opacity-60 dark:border-glass-edge/80 dark:bg-glass/60"
      >
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-heading">
          {t("market.newProduct.draft.confirm")}
        </Text>
      </Pressable>
    </View>
  );
}

export type PreviewProduct = {
  brand: string;
  newBrand: boolean;
  name: string;
  category: string;
  description: string;
  benefits: string[];
  concerns: string[];
  usage: string;
  ingredients: string[];
  sizes: { label: string; price: number; compareAtPrice: number | null; stock: number }[];
};

/** The page as buyers will see it, in the product page's order; tapping a photo makes it the main one. */
export function ProductPreview({ product, photos, onMain, locale }: { product: PreviewProduct; photos: ProductPhoto[]; onMain: (uri: string) => void; locale: MarketLocale }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const main = photos[0];
  return (
    <GlassSurface radius={16} className="overflow-hidden">
      {main && (
        <View style={{ height: 260, experimental_backgroundImage: `radial-gradient(ellipse 80% 70% at 50% 35%, ${colors.stage} 0%, ${colors.stageDeep} 100%)` }}>
          <Image source={{ uri: main.uri }} style={{ width: "100%", height: 260 }} contentFit="contain" accessible={false} />
        </View>
      )}
      {photos.length > 1 && (
        <View className="pt-3">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4">
            {photos.map((photo, i) => (
              <Pressable
                key={photo.uri}
                accessibilityRole="radio"
                accessibilityLabel={`${t("market.newProduct.mainPhoto")} ${i + 1}`}
                accessibilityState={{ selected: i === 0 }}
                onPress={() => onMain(photo.uri)}
                className="overflow-hidden rounded-xl border-2 active:opacity-70"
                style={{ borderColor: i === 0 ? colors.brand : "transparent" }}
              >
                <Image source={{ uri: photo.uri }} style={{ width: 56, height: 56 }} contentFit="cover" accessible={false} />
              </Pressable>
            ))}
          </ScrollView>
          <Text maxFontSizeMultiplier={1.3} className="mt-2 px-4 text-left font-sans text-[13px] text-foreground-muted">
            {t("market.newProduct.makeMain")}
          </Text>
        </View>
      )}
      <View className="p-4">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-foreground-muted">
          {product.brand}
          {product.newBrand ? ` · ${t("market.newProduct.newBrand")}` : ""}
        </Text>
        <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans-semibold text-[18px] leading-[23px] text-heading">
          {product.name}
        </Text>
        <Text maxFontSizeMultiplier={1.2} className="mt-1 text-left font-sans text-[14px] text-foreground-muted">
          {product.category}
        </Text>
        <View className="my-3.5" style={{ ...hairline, backgroundColor: colors.searchFieldEdge }} />
        {product.sizes.map((size) => (
          <View key={size.label} className="flex-row items-center gap-2 py-1.5">
            <Text maxFontSizeMultiplier={1.2} className="flex-1 text-left font-sans-medium text-[15px] text-heading">
              {size.label}
            </Text>
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[14px] text-foreground-muted">
              {t("market.listing.inStock", { count: size.stock })}
            </Text>
            {size.compareAtPrice !== null && (
              <Text maxFontSizeMultiplier={1.2} className="text-left font-sans text-[14px] text-foreground-muted line-through">
                {formatMad(size.compareAtPrice, locale)}
              </Text>
            )}
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
              {formatMad(size.price, locale)}
            </Text>
          </View>
        ))}
        {product.description !== "" && <Section title={t("market.product.about")} body={product.description} />}
        {product.benefits.length > 0 && <Section title={t("market.product.benefits")} body={product.benefits.map((benefit) => `• ${benefit}`).join("\n")} />}
        {product.ingredients.length > 0 && <Section title={t("market.product.ingredients")} body={product.ingredients.join(", ")} latin />}
        {product.concerns.length > 0 && <Section title={t("market.product.concerns")} body={product.concerns.join(" · ")} />}
        {product.usage !== "" && <Section title={t("market.product.usage")} body={product.usage} />}
      </View>
    </GlassSurface>
  );
}

function Section({ title, body, latin }: { title: string; body: string; latin?: boolean }) {
  return (
    <View className="mt-4">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[15px] text-heading">
        {title}
      </Text>
      <Text
        maxFontSizeMultiplier={1.3}
        className="mt-1 text-left font-sans text-[14px] leading-[21px] text-foreground"
        // INCI names are Latin in every language: keep them left to right.
        style={latin ? { writingDirection: "ltr", textAlign: "left" } : undefined}
      >
        {body}
      </Text>
    </View>
  );
}
