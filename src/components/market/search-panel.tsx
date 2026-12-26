import { useUser } from "@clerk/expo";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Pressable, ScrollView, Text, View, type TextInput as NativeTextInput } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Image } from "@/components/app-image";
import { GlassSurface } from "@/components/glass/glass-surface";
import { categoryIcon } from "@/components/market/category-icon";
import { FilterChip } from "@/components/market/filter-chip";
import { transcriptStyle, VoiceControls } from "@/components/voice/voice-controls";
import { imageKitUrl } from "@/lib/imagekit";
import { clearRecentSearches, type ExploreState, setSearchText, useRecentSearches, useSuggestions } from "@/lib/marketplace/explore";
import type { ListingCard } from "@/lib/marketplace/catalog";
import { useRecentCards } from "@/lib/marketplace/history";
import type { useDictation } from "@/lib/use-dictation";
import { formatMad, isMarketLocale } from "@/shared/marketplace";
import { TextInput } from "@/components/text-input";
import { useThemeColors } from "@/theme/colors";

/**
 * The search page's parts (search-overlay.tsx): the field itself, voice search while it listens, and the
 * suggestions under the field. They write to the one Explore search (src/lib/marketplace/explore.ts).
 */

/** Categories whose name (in any language) holds the words, for the suggestions (two at most). */
export function matchCategories<T extends { names: Record<string, string | null | undefined> }>(text: string, categories: T[]): T[] {
  const words = fold(text);
  if (words.length < 2) return [];
  return categories.filter((category) => Object.values(category.names).some((name) => fold(name ?? "").includes(words))).slice(0, 2);
}

/** Lower case without accents, so "creme" finds "Crème" (category suggestions). */
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

export const SEARCH_BAR_HEIGHT = 46;

/**
 * The search field. Results follow as the buyer types (once typing pauses); pressing Search sends the
 * words, which lets Neem read a sentence. It fills its container, which the search page animates.
 * With nothing typed, the microphone searches by voice.
 */
export function SearchBar({
  explore,
  inputRef,
  onSubmit,
  onVoice,
}: {
  explore: ExploreState;
  inputRef: React.RefObject<NativeTextInput | null>;
  onSubmit: () => void;
  onVoice: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <View
      className="flex-row items-center gap-2.5 rounded-full border-[1.5px] pe-1 ps-4"
      style={{
        flex: 1,
        backgroundColor: colors.searchField,
        borderColor: colors.brand,
      }}
    >
      <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={18} weight="semibold" tintColor={colors.mark} />
      <TextInput
        ref={inputRef}
        value={explore.text}
        onChangeText={setSearchText}
        onSubmitEditing={onSubmit}
        placeholder={t("market.explore.searchPlaceholder")}
        placeholderTextColor={colors.foregroundMuted}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="never"
        maxLength={120}
        accessibilityLabel={t("market.explore.searchPlaceholder")}
        maxFontSizeMultiplier={1.2}
        className="flex-1 text-left font-sans text-[16px] text-heading"
        style={{ paddingVertical: 0 }}
      />
      {explore.text !== "" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("market.explore.clearSearch")}
          hitSlop={8}
          onPress={() => setSearchText("")}
          className="h-9 w-10 items-center justify-center active:opacity-60"
        >
          <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel" }} size={18} tintColor={colors.foregroundMuted} />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("market.explore.voiceSearch")}
          hitSlop={6}
          onPress={onVoice}
          className="h-9 w-10 items-center justify-center active:opacity-60"
        >
          <SymbolView name={{ ios: "mic", android: "mic" }} size={19} tintColor={colors.mark} />
        </Pressable>
      )}
    </View>
  );
}

/** Voice search while it listens: the words as they are heard (or an example), and the voice controls. */
export function VoicePanel({ dictation }: { dictation: ReturnType<typeof useDictation> }) {
  const { t } = useTranslation();
  return (
    <Animated.View entering={FadeIn.duration(180)}>
      <GlassSurface radius={16} className="gap-3 px-4 pb-3 pt-4">
        <View className="min-h-[44px] justify-center px-1">
          {dictation.transcript ? (
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[17px] leading-[24px] text-heading" style={transcriptStyle(dictation.language)}>
              {dictation.transcript}
            </Text>
          ) : (
            <>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-semibold text-[17px] text-heading">
                {t("market.explore.voiceListening")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[14px] text-foreground-muted">
                {t("market.explore.voiceHint")}
              </Text>
            </>
          )}
        </View>
        <VoiceControls dictation={dictation} />
      </GlassSurface>
    </Animated.View>
  );
}

/**
 * What search offers while the buyer types: the words themselves, matching categories, brands and
 * products. With nothing typed: recent searches, what is trending, the biggest brands and the products
 * viewed lately.
 */
export function Suggestions({
  text,
  city,
  categoryMatches,
  categoryName,
  onSearch,
  onBrand,
  onCategory,
  onProduct,
}: {
  text: string;
  city: string;
  categoryMatches: { id: string; icon: string | null }[];
  categoryName: (id: string) => string;
  onSearch: (words: string) => void;
  onBrand: (slug: string) => void;
  onCategory: (id: string) => void;
  onProduct: (slug: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const recent = useRecentSearches();
  const suggestions = useSuggestions(text, city, true);
  const { isSignedIn } = useUser();
  const viewed = useRecentCards(city, isSignedIn === true);
  const words = text.trim();

  if (words === "") {
    return (
      <Animated.View entering={FadeIn.duration(160)}>
        {recent.length > 0 && (
          <>
            <View className="mt-2 flex-row items-center justify-between px-1">
              <PanelTitle>{t("market.explore.recentTitle")}</PanelTitle>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={clearRecentSearches} className="active:opacity-60">
                <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-mark">
                  {t("market.explore.clearRecent")}
                </Text>
              </Pressable>
            </View>
            <View className="mt-2 flex-row flex-wrap gap-2">
              {recent.map((entry) => (
                <FilterChip key={entry} label={entry} active={false} onPress={() => onSearch(entry)} />
              ))}
            </View>
          </>
        )}
        {suggestions && suggestions.trending.length > 0 && (
          <>
            <View className="mt-5 px-1">
              <PanelTitle>{t("market.explore.trendingTitle")}</PanelTitle>
            </View>
            <View className="mt-2.5 flex-row flex-wrap gap-2">
              {suggestions.trending.map((entry) => (
                <FilterChip key={entry} label={entry} active={false} onPress={() => onSearch(entry)} />
              ))}
            </View>
          </>
        )}
        {suggestions && suggestions.brands.length > 0 && (
          <>
            <View className="mt-5 px-1">
              <PanelTitle>{t("market.explore.popularBrands")}</PanelTitle>
            </View>
            <View className="mt-2.5 flex-row flex-wrap gap-2">
              {suggestions.brands.map((brand) => (
                <FilterChip key={brand.slug} label={brand.name} active={false} onPress={() => onBrand(brand.slug)} />
              ))}
            </View>
          </>
        )}
        {viewed.length > 0 && (
          <View className="mt-6">
            <View className="px-1">
              <PanelTitle>{t("market.home.recent")}</PanelTitle>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="-mx-3 mt-2.5" contentContainerClassName="gap-2.5 px-3">
              {viewed.map((product) => (
                <ViewedProduct key={product.slug} product={product} onPress={() => onProduct(product.slug)} />
              ))}
            </ScrollView>
          </View>
        )}
      </Animated.View>
    );
  }

  return (
    <View className="mt-1">
      <SuggestionRow icon={{ ios: "magnifyingglass", android: "search" }} label={t("market.explore.searchFor", { query: words })} strong onPress={() => onSearch(words)} />
      {categoryMatches.map((category) => (
        <SuggestionRow
          key={category.id}
          icon={categoryIcon(category.icon)}
          label={categoryName(category.id)}
          hint={t("market.explore.categoryHint")}
          onPress={() => onCategory(category.id)}
        />
      ))}
      {suggestions?.brands.map((brand) => (
        <SuggestionRow
          key={brand.slug}
          icon={{ ios: "tag", android: "sell" }}
          label={brand.name}
          hint={t(brand.count === 1 ? "market.explore.brandProductsOne" : "market.explore.brandProductsMany", { count: brand.count })}
          onPress={() => onBrand(brand.slug)}
        />
      ))}
      {suggestions?.products.map((product) => (
        <SuggestionRow
          key={product.slug}
          leading={
            <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-[12px]" style={{ backgroundColor: colors.stage }}>
              {product.imagePath ? (
                <Image source={{ uri: imageKitUrl(product.imagePath, { width: 40 }) }} style={{ width: 40, height: 40 }} contentFit="contain" accessible={false} />
              ) : (
                <SymbolView name={categoryIcon(product.icon)} size={18} tintColor={colors.mark} />
              )}
            </View>
          }
          label={product.name}
          hint={product.elsewhere ? `${product.brand} · ${t("market.explore.elsewhereHint")}` : product.brand}
          onPress={() => onProduct(product.slug)}
        />
      ))}
    </View>
  );
}

/** A product viewed lately: its photo and price, enough to recognise it. */
function ViewedProduct({ product, onPress }: { product: ListingCard; onPress: () => void }) {
  const { i18n } = useTranslation();
  const colors = useThemeColors();
  const price = formatMad(product.price, isMarketLocale(i18n.language) ? i18n.language : "en");
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${product.name}, ${price}`} onPress={onPress} className="w-[104px] active:opacity-70">
      <View className="h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-[12px]" style={{ backgroundColor: colors.stage }}>
        {product.imagePath ? (
          <Image source={{ uri: imageKitUrl(product.imagePath, { width: 104 }) }} style={{ width: 104, height: 104 }} contentFit="cover" accessible={false} />
        ) : (
          <SymbolView name={categoryIcon(product.icon)} size={32} weight="light" tintColor={colors.mark} />
        )}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="mt-1.5 text-left font-sans text-[12px] text-foreground-muted">
        {product.name}
      </Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[14px] text-heading">
        {price}
      </Text>
    </Pressable>
  );
}

function SuggestionRow({
  icon,
  leading,
  label,
  hint,
  strong = false,
  trailing,
  onPress,
}: {
  icon?: SymbolViewProps["name"];
  leading?: React.ReactNode;
  label: string;
  hint?: string;
  strong?: boolean;
  trailing?: React.ReactNode;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ? `${label}, ${hint}` : label} onPress={onPress}>
      {({ pressed }) => (
        <View className="min-h-[50px] flex-row items-center gap-2.5 rounded-xl py-1.5" style={{ backgroundColor: pressed ? `${colors.heading}0D` : "transparent" }}>
          {leading ?? (
            <View className="w-10 items-center">{icon && <SymbolView name={icon} size={18} tintColor={colors.foregroundMuted} />}</View>
          )}
          <View className="flex-1">
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className={`text-left text-[16px] text-heading ${strong ? "font-sans-semibold" : "font-sans-medium"}`}>
              {label}
            </Text>
            {hint && (
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} className="mt-0.5 text-left font-sans text-[13px] text-foreground-muted">
                {hint}
              </Text>
            )}
          </View>
          {trailing ?? (
            // An arrow pointing up and back, toward the field; flipped in Arabic.
            <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}>
              <SymbolView name={{ ios: "arrow.up.left", android: "north_west" }} size={13} weight="semibold" tintColor={colors.foregroundSubtle} />
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

function PanelTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[16px] text-heading">
      {children}
    </Text>
  );
}
