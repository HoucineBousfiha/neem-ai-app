import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, I18nManager, Keyboard, Pressable, ScrollView, Text, type TextInput, useWindowDimensions, View } from "react-native";
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useExploreLabels } from "@/components/market/explore-labels";
import { matchCategories, SearchBar, Suggestions, VoicePanel } from "@/components/market/search-panel";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";
import { productHref } from "@/lib/marketplace/catalog";
import { useMarketCity } from "@/lib/marketplace/city";
import { openExplore, searchFor, startFreshSearch, submitSearch, useExplore } from "@/lib/marketplace/explore";
import { useMarketplaceMeta } from "@/lib/marketplace-meta";
import { useDictation } from "@/lib/use-dictation";
import { useThemeColors } from "@/theme/colors";

/** Where the field was tapped, in window points (measureInWindow), and whether its microphone was. */
export type SearchFrom = { x: number; y: number; width: number; height: number; voice?: boolean };

const BAR_HEIGHT = 52;
const SIDE = 16;
// Under the status bar, where Explore's search bar sits once it has stuck to the top.
const BAR_TOP = 14;
const CANCEL_GAP = 12;
const OPEN = { duration: 280, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 220, easing: Easing.inOut(Easing.cubic) };

/**
 * Home's search mode: the field the buyer tapped doesn't send them to another page, it becomes the
 * search. The real field starts exactly over Home's (same place, size and look) and glides up to the
 * top as the page fades to the canvas, the keyboard rises and the suggestions come in under it.
 * Cancel plays it back down into Home's field. Searching hands over to Explore's results.
 */
export function SearchOverlay({ from, onClose }: { from: SearchFrom; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const tabBarSpace = useTabBarSpace();
  const explore = useExplore();
  const city = useMarketCity();
  const labels = useExploreLabels();
  const meta = useMarketplaceMeta();
  const categories = meta.status === "ready" ? meta.meta.categories : [];
  const input = useRef<TextInput>(null);
  const [cancelWidth, setCancelWidth] = useState(64);
  const progress = useSharedValue(0);
  const closing = useRef(false);

  const rtl = I18nManager.isRTL;
  const targetTop = insets.top + BAR_TOP;
  const targetWidth = screen - SIDE * 2 - cancelWidth - CANCEL_GAP;
  // React Native swaps left and right in Arabic, so `left` here is the start side; the tapped field's
  // window x is measured from the left edge, so in Arabic it becomes its distance from the right.
  const fromStart = rtl ? screen - from.x - from.width : from.x;

  useEffect(() => {
    // A fresh search, as Home's search always starts; the keyboard rises with the glide.
    startFreshSearch();
    progress.set(withTiming(1, OPEN));
    if (!from.voice) input.current?.focus();
  }, [progress, from.voice]);

  const close = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Keyboard.dismiss();
    if (then) {
      // Leaving for another page: it covers this one, so no need to play the way back.
      then();
      setTimeout(onClose, 350);
      return;
    }
    progress.set(withTiming(0, CLOSE, (done) => {
        if (done) scheduleOnRN(onClose);
      }));
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  const dictation = useDictation((said) => {
    searchFor(said);
    close(() => router.navigate("/explore"));
  });
  const listening = dictation.status !== "idle";
  // Opened from the microphone: listen at once.
  const startVoice = useRef(from.voice === true);
  useEffect(() => {
    if (!startVoice.current) return;
    startVoice.current = false;
    void dictation.start();
  }, [dictation]);

  const bar = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      top: interpolate(p, [0, 1], [from.y, targetTop]),
      left: interpolate(p, [0, 1], [fromStart, SIDE]),
      width: interpolate(p, [0, 1], [from.width, targetWidth]),
      height: interpolate(p, [0, 1], [from.height, BAR_HEIGHT]),
    };
  });
  const veil = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const panel = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.35, 1], [0, 1], "clamp"),
    transform: [{ translateY: interpolate(progress.get(), [0, 1], [18, 0]) }],
  }));
  const cancel = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.4, 1], [0, 1], "clamp"),
    transform: [{ translateX: interpolate(progress.get(), [0, 1], [rtl ? -12 : 12, 0]) }],
  }));

  return (
    <View className="absolute inset-0" style={{ zIndex: 20 }}>
      <Animated.View pointerEvents="none" className="absolute inset-0" style={[{ backgroundColor: colors.canvas }, veil]} />

      <Animated.View style={[{ position: "absolute", top: targetTop + BAR_HEIGHT + 8, bottom: 0, left: 0, right: 0 }, panel]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: tabBarSpace + 24 }}
          showsVerticalScrollIndicator={false}
        >
          {listening ? (
            <VoicePanel dictation={dictation} />
          ) : (
            <Suggestions
              text={explore.text}
              city={city}
              categoryMatches={matchCategories(explore.text, categories)}
              categoryName={labels.category}
              onSearch={(words) => {
                searchFor(words);
                close(() => router.navigate("/explore"));
              }}
              onBrand={(slug) => close(() => openExplore({ brand: slug }))}
              onCategory={(id) => close(() => openExplore({ category: id }))}
              onProduct={(slug) => close(() => router.push(productHref(slug)))}
            />
          )}
        </ScrollView>
      </Animated.View>

      <Animated.View style={[{ position: "absolute" }, bar]}>
        <SearchBar
          fill
          explore={explore}
          inputRef={input}
          onSubmit={() => {
            if (explore.text.trim() === "") return;
            submitSearch();
            close(() => router.navigate("/explore"));
          }}
          onVoice={() => void dictation.start()}
        />
      </Animated.View>

      <Animated.View
        onLayout={(event) => setCancelWidth(Math.ceil(event.nativeEvent.layout.width))}
        style={[{ position: "absolute", top: targetTop, height: BAR_HEIGHT, justifyContent: "center", right: SIDE }, cancel]}
      >
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => close()} className="active:opacity-60">
          <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-[16px] text-brand">
            {t("market.explore.cancelSearch")}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
