import { router, usePathname } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, I18nManager, Keyboard, Pressable, ScrollView, useWindowDimensions, View, type TextInput as NativeTextInput } from "react-native";
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useExploreLabels } from "@/components/market/explore-labels";
import { matchCategories, SEARCH_BAR_HEIGHT, SearchBar, Suggestions, VoicePanel } from "@/components/market/search-panel";
import { productHref } from "@/lib/marketplace/catalog";
import { useShownCities } from "@/lib/marketplace/city";
import { openExplore, restoreExplore, searchFor, showExplore, submitSearch, useExplore } from "@/lib/marketplace/explore";
import { closeSearch, type SearchFrom, useSearchFrom } from "@/lib/marketplace/search-mode";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { useDictation } from "@/lib/use-dictation";
import { useThemeColors } from "@/theme/colors";

/** The bar's margins, as on Home and Categories; and where it starts beside the back arrow. */
const SIDE = 12;
const BESIDE_BACK = 46;
// Under the status bar, where the search field of Categories sits.
const BAR_TOP = 2;
const OPEN = { duration: 280, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 230, easing: Easing.inOut(Easing.cubic) };
// The page searched for is laid out under the search page before it is shown.
const HAND_OVER_MS = 90;

/** Closed without a search: the results behind stay as they were. */
const closeUnsearched = () => {
  restoreExplore();
  closeSearch();
};

/** Mounted once over every screen (src/app/_layout.tsx); shows while search is open. */
export function SearchHost() {
  const from = useSearchFrom();
  return from ? <SearchOverlay from={from} /> : null;
}

/**
 * The search page. What was tapped doesn't send the buyer to another page: it becomes the search.
 * - Opening: the real field starts exactly over the tapped one, slides into place making room for the
 *   back arrow, the page behind fades away, the suggestions fade in and the keyboard rises.
 * - Back plays it in reverse, into the field that was tapped, with the search as it was.
 * - Searching goes the other way: the arrow leaves and the field widens into the field of the
 *   results (Categories) as they appear under it.
 * It covers the tab bar, so nothing competes with the search.
 */
function SearchOverlay({ from }: { from: SearchFrom }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const explore = useExplore();
  const city = useShownCities();
  const labels = useExploreLabels();
  const meta = useMarketplaceMeta();
  const categories = meta.status === "ready" ? meta.meta.categories : [];
  const input = useRef<NativeTextInput>(null);
  const closing = useRef(false);
  /** 0: over what was tapped. 1: the search page. */
  const opened = useSharedValue(0);
  /** 0: the search page. 1: gone, over the page searched for. */
  const left = useSharedValue(0);
  /** Whether that page has the field at its top (the results), or not (a product). */
  const toField = useSharedValue(true);

  const rtl = I18nManager.isRTL;
  const top = insets.top + BAR_TOP;
  // React Native swaps left and right in Arabic, so `left` here is the start side; what was tapped is
  // measured from the left edge, so in Arabic it becomes its distance from the right.
  const fromStart = rtl ? screen - from.x - from.width : from.x;

  useEffect(() => {
    opened.set(withTiming(1, OPEN));
    if (!from.voice) input.current?.focus();
  }, [opened, from.voice]);

  // The field moves first; the suggestions mount a moment later, still unseen, so the start is smooth.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setFilled(true), 50);
    return () => clearTimeout(timer);
  }, []);

  /** Back to where search was opened, with the search as it was. */
  const cancel = () => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    opened.set(
      withTiming(0, CLOSE, (done) => {
        if (done) scheduleOnRN(closeUnsearched);
      }),
    );
  };

  /** On to another page: it opens under this one, which then lifts off it. */
  const leave = (go: () => void, { field = true }: { field?: boolean } = {}) => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    go();
    toField.set(field);
    // A pushed page slides in first; the results are a tab, already in place.
    left.set(
      withDelay(
        field ? HAND_OVER_MS : 280,
        withTiming(1, CLOSE, (done) => {
          if (done) scheduleOnRN(field ? closeSearch : closeUnsearched);
        }),
      ),
    );
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      cancel();
      return true;
    });
    return () => sub.remove();
  });

  // Another page opened behind (a notification, a link): search gives it the screen.
  const path = usePathname();
  const openedOn = useRef(path);
  useEffect(() => {
    if (path !== openedOn.current && !closing.current) closeUnsearched();
  }, [path]);

  const dictation = useDictation((said) => {
    searchFor(said);
    leave(showExplore);
  });
  const listening = dictation.status !== "idle";
  // Opened from a microphone: listen at once.
  const startVoice = useRef(from.voice === true);
  useEffect(() => {
    if (!startVoice.current) return;
    startVoice.current = false;
    void dictation.start();
  }, [dictation]);

  const bar = useAnimatedStyle(() => {
    const p = opened.get();
    const widen = toField.get() ? left.get() : 0;
    const start = interpolate(p, [0, 1], [fromStart, BESIDE_BACK]);
    const width = interpolate(p, [0, 1], [from.width, screen - BESIDE_BACK - SIDE]);
    return {
      top: interpolate(p, [0, 1], [from.y, top]),
      left: start - (BESIDE_BACK - SIDE) * widen,
      width: width + (BESIDE_BACK - SIDE) * widen,
      height: interpolate(p, [0, 1], [from.height, SEARCH_BAR_HEIGHT]),
      opacity: toField.get() ? 1 : 1 - left.get(),
    };
  });
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(opened.get(), [0, 0.6], [0, 1], "clamp") * (1 - left.get()) }));
  const panel = useAnimatedStyle(() => ({ opacity: interpolate(opened.get(), [0.4, 1], [0, 1], "clamp") * (1 - left.get()) }));
  const arrow = useAnimatedStyle(() => ({
    opacity: interpolate(opened.get(), [0.4, 1], [0, 1], "clamp") * (1 - left.get()),
    transform: [{ translateX: interpolate(opened.get(), [0, 1], [rtl ? -14 : 14, 0]) }],
  }));

  return (
    <View className="absolute inset-0" accessibilityViewIsModal>
      <Animated.View className="absolute inset-0" style={[{ backgroundColor: colors.canvas }, veil]} />

      <Animated.View style={[{ position: "absolute", top: top + SEARCH_BAR_HEIGHT + 8, bottom: 0, left: 0, right: 0 }, panel]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: insets.bottom + 24 }}
          showsVerticalScrollIndicator={false}
        >
          {listening ? (
            <VoicePanel dictation={dictation} />
          ) : filled ? (
            <Suggestions
              text={explore.text}
              city={city}
              categoryMatches={matchCategories(explore.text, categories)}
              categoryName={labels.category}
              onSearch={(words) => {
                searchFor(words);
                leave(showExplore);
              }}
              onBrand={(slug) => leave(() => openExplore({ brand: slug }))}
              onCategory={(id) => leave(() => openExplore({ category: id }))}
              onProduct={(slug) => leave(() => router.push(productHref(slug)), { field: false })}
            />
          ) : null}
        </ScrollView>
      </Animated.View>

      <Animated.View style={[{ position: "absolute", top, left: 0, width: BESIDE_BACK, height: SEARCH_BAR_HEIGHT }, arrow]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("market.product.back")} onPress={cancel} className="flex-1 items-center justify-center active:opacity-50">
          <SymbolView name={{ ios: "chevron.left", android: "arrow_back" }} size={21} weight="medium" tintColor={colors.heading} style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }} />
        </Pressable>
      </Animated.View>

      <Animated.View className="overflow-hidden rounded-full" style={[{ position: "absolute" }, bar]}>
        <SearchBar
          explore={explore}
          inputRef={input}
          onSubmit={() => {
            if (explore.text.trim() === "") return;
            submitSearch();
            leave(showExplore);
          }}
          onVoice={() => void dictation.start()}
        />
      </Animated.View>
    </View>
  );
}
