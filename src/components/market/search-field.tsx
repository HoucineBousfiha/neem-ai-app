import { SymbolView } from "expo-symbols";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { SEARCH_BAR_HEIGHT } from "@/components/market/search-panel";
import { useShownCities } from "@/lib/marketplace/city";
import { setSearchText, useSuggestions } from "@/lib/marketplace/explore";
import { openSearch, useSearchFrom } from "@/lib/marketplace/search-mode";
import { useThemeColors } from "@/theme/colors";

/**
 * The search field as a page shows it. Tapping it opens the search page (SearchOverlay), whose real
 * field starts exactly over this one and moves from there, so it reads as the same field coming
 * alive; this one hides meanwhile. It looks just like that field, so the hand-over can't be seen.
 */
export function SearchField({ words = "" }: { /** What was searched (Categories); the hint otherwise. */ words?: string }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const box = useRef<View>(null);
  const hidden = useSearchFrom() !== null;
  const label = t("market.explore.searchPlaceholder");
  // Read before it's needed, so the search page opens complete instead of filling in.
  useSuggestions("", useShownCities(), true);
  const open = (voice: boolean) => box.current?.measureInWindow((x, y, width, height) => openSearch({ x, y, width, height, voice }, { keepWords: words !== "" }));
  return (
    <Pressable accessibilityRole="search" accessibilityLabel={words || label} onPress={() => open(false)}>
      <View
        ref={box}
        collapsable={false}
        className="flex-row items-center gap-2.5 rounded-full border-[1.5px] pe-1 ps-4"
        style={{ height: SEARCH_BAR_HEIGHT, opacity: hidden ? 0 : 1, backgroundColor: colors.searchField, borderColor: colors.brand }}
      >
        <SymbolView name={{ ios: "magnifyingglass", android: "search" }} size={18} weight="semibold" tintColor={colors.mark} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className={`flex-1 text-left font-sans text-[16px] ${words ? "text-heading" : "text-foreground-muted"}`}>
          {words || label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={words ? t("market.explore.clearSearch") : t("market.explore.voiceSearch")}
          hitSlop={4}
          onPress={() => (words ? setSearchText("") : open(true))}
          className="h-9 w-10 items-center justify-center active:opacity-60"
        >
          {words ? (
            <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel" }} size={18} tintColor={colors.foregroundMuted} />
          ) : (
            <SymbolView name={{ ios: "mic", android: "mic" }} size={19} tintColor={colors.mark} />
          )}
        </Pressable>
      </View>
    </Pressable>
  );
}

/** Search from a page without a field (a product, a shop): the round button grows into the field. */
export function SearchButton({ size = 44 }: { size?: number }) {
  const { t } = useTranslation();
  const box = useRef<View>(null);
  const hidden = useSearchFrom() !== null;
  return (
    <View ref={box} collapsable={false} style={{ opacity: hidden ? 0 : 1 }}>
      <GlassIconButton
        icon={{ ios: "magnifyingglass", android: "search" }}
        label={t("market.explore.openSearch")}
        size={size}
        onPress={() => box.current?.measureInWindow((x, y, width, height) => openSearch({ x, y, width, height }))}
      />
    </View>
  );
}
