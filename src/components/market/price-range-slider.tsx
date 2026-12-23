import { useState } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Text, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { selectionHaptic } from "@/lib/haptics";
import { useThemeColors } from "@/theme/colors";

const THUMB = 28;
const BARS_HEIGHT = 46;
/** Prices move in steps of 10 MAD (in centimes). */
const STEP = 1_000;

type Range = { min: number | null; max: number | null };

/**
 * Explore's price filter: the products' prices as bars (how many sit at each price), with two
 * handles to keep a range. The bars inside the range light up while dragging, and the range reads
 * above in words; letting go applies it. A handle back at its end means no limit on that side.
 * Cheapest is at the start of the line, so it runs right to left in Arabic.
 */
export function PriceRangeSlider({
  bounds,
  histogram,
  value,
  format,
  onChange,
}: {
  /** The cheapest and dearest price among the results, in centimes. */
  bounds: { min: number; max: number };
  histogram: number[];
  value: Range;
  /** The range in words ("100 – 200 MAD", "Any price"). */
  format: (min: number | null, max: number | null) => string;
  onChange: (range: Range) => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const rtl = I18nManager.isRTL;
  const lo = Math.floor(bounds.min / STEP) * STEP;
  const hi = Math.max(lo + STEP, Math.ceil(bounds.max / STEP) * STEP);
  const span = hi - lo;

  const width = useSharedValue(0);
  // Logical positions from the cheap end, 0 to 1 (drawn mirrored in Arabic).
  const low = useSharedValue(value.min !== null ? Math.min(1, Math.max(0, (value.min - lo) / span)) : 0);
  const high = useSharedValue(value.max !== null ? Math.min(1, Math.max(0, (value.max - lo) / span)) : 1);
  const startLow = useSharedValue(0);
  const startHigh = useSharedValue(1);
  const [shown, setShown] = useState<Range>(value);

  const priceAt = (share: number) => {
    "worklet";
    return Math.round((lo + share * span) / STEP) * STEP;
  };
  const rangeOf = (from: number, to: number): Range => {
    "worklet";
    return { min: from <= 0.001 ? null : priceAt(from), max: to >= 0.999 ? null : priceAt(to) };
  };

  // The words above follow the handles step by step, with a light tick at each step.
  const showStep = (min: number | null, max: number | null) => {
    setShown((current) => {
      if (current.min === min && current.max === max) return current;
      selectionHaptic();
      return { min, max };
    });
  };
  useAnimatedReaction(
    () => rangeOf(low.get(), high.get()),
    (next, previous) => {
      if (!previous || next.min !== previous.min || next.max !== previous.max) scheduleOnRN(showStep, next.min, next.max);
    },
  );

  const commit = (min: number | null, max: number | null) => onChange({ min, max });
  const direction = rtl ? -1 : 1;
  const gap = STEP / span;

  const lowPan = Gesture.Pan()
    .hitSlop(12)
    .onBegin(() => startLow.set(low.get()))
    .onUpdate((event) => {
      const track = width.get() - THUMB;
      if (track <= 0) return;
      low.set(Math.min(Math.max(0, startLow.get() + (direction * event.translationX) / track), high.get() - gap));
    })
    .onEnd(() => {
      const range = rangeOf(low.get(), high.get());
      scheduleOnRN(commit, range.min, range.max);
    });
  const highPan = Gesture.Pan()
    .hitSlop(12)
    .onBegin(() => startHigh.set(high.get()))
    .onUpdate((event) => {
      const track = width.get() - THUMB;
      if (track <= 0) return;
      high.set(Math.max(Math.min(1, startHigh.get() + (direction * event.translationX) / track), low.get() + gap));
    })
    .onEnd(() => {
      const range = rangeOf(low.get(), high.get());
      scheduleOnRN(commit, range.min, range.max);
    });

  // Physical positions: the track is laid out left to right, the cheap end on the right in Arabic.
  const physical = (share: number) => {
    "worklet";
    return rtl ? 1 - share : share;
  };
  const lowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: physical(low.get()) * (width.get() - THUMB) }] }));
  const highStyle = useAnimatedStyle(() => ({ transform: [{ translateX: physical(high.get()) * (width.get() - THUMB) }] }));
  const fillStyle = useAnimatedStyle(() => {
    const track = width.get() - THUMB;
    const a = physical(low.get()) * track;
    const b = physical(high.get()) * track;
    return { left: Math.min(a, b) + THUMB / 2, width: Math.abs(b - a) };
  });

  const peak = Math.max(1, ...histogram);
  const bars = rtl ? [...histogram].reverse() : histogram;
  const lit = (index: number) => {
    const logical = rtl ? histogram.length - 1 - index : index;
    const from = logical / histogram.length;
    const to = (logical + 1) / histogram.length;
    const min = shown.min === null ? 0 : (shown.min - lo) / span;
    const max = shown.max === null ? 1 : (shown.max - lo) / span;
    return to > min && from < max;
  };

  // VoiceOver and TalkBack move each handle a step at a time.
  const adjust = (which: "min" | "max", steps: number) => {
    const current = which === "min" ? low.get() : high.get();
    const next = Math.min(1, Math.max(0, current + (steps * STEP) / span));
    if (which === "min") low.set(Math.min(next, high.get() - gap));
    else high.set(Math.max(next, low.get() + gap));
    const range = rangeOf(low.get(), high.get());
    commit(range.min, range.max);
  };

  const thumb = (which: "min" | "max") => (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={which === "min" ? t("market.explore.minPrice") : t("market.explore.maxPrice")}
      accessibilityValue={{ text: format(shown.min, shown.max) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => adjust(which, event.nativeEvent.actionName === "increment" ? 1 : -1)}
      className="items-center justify-center rounded-full"
      style={{
        width: THUMB,
        height: THUMB,
        backgroundColor: colors.canvas,
        borderWidth: 2,
        borderColor: colors.brand,
        boxShadow: [{ offsetX: 0, offsetY: 3, blurRadius: 8, spreadDistance: -2, color: colors.glassShadow }],
      }}
    >
      <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.brand }} />
    </View>
  );

  return (
    <GestureHandlerRootView>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] text-heading">
        {format(shown.min, shown.max)}
      </Text>
      {/* Laid out left to right on purpose: positions are mirrored by hand in Arabic. */}
      <View style={{ direction: "ltr" }} className="mt-3" onLayout={(event) => width.set(event.nativeEvent.layout.width)}>
        <View className="flex-row items-end gap-[3px]" style={{ height: BARS_HEIGHT, paddingHorizontal: THUMB / 2 }}>
          {bars.map((count, index) => (
            <View
              key={index}
              className="flex-1 rounded-t-[3px]"
              style={{ height: Math.max(3, (count / peak) * BARS_HEIGHT), backgroundColor: lit(index) ? colors.brand : colors.searchFieldEdge, opacity: lit(index) ? 0.85 : 1 }}
            />
          ))}
        </View>
        <View style={{ height: THUMB }} className="justify-center">
          <View className="absolute h-[3px] rounded-full" style={{ left: THUMB / 2, right: THUMB / 2, backgroundColor: colors.searchFieldEdge }} />
          <Animated.View className="absolute h-[3px] rounded-full" style={[{ backgroundColor: colors.brand }, fillStyle]} />
          <GestureDetector gesture={lowPan}>
            <Animated.View className="absolute left-0" style={lowStyle}>
              {thumb("min")}
            </Animated.View>
          </GestureDetector>
          <GestureDetector gesture={highPan}>
            <Animated.View className="absolute left-0" style={highStyle}>
              {thumb("max")}
            </Animated.View>
          </GestureDetector>
        </View>
      </View>
    </GestureHandlerRootView>
  );
}
