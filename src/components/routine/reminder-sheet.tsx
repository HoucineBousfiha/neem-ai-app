import { getCalendars } from "expo-localization";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, Pressable, type ScrollView, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  type SharedValue,
  SlideInDown,
  SlideOutDown,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { formatTime } from "@/components/schedule/format";
import { PrimaryButton } from "@/components/welcome/primary-button";
import type { Slot } from "@/lib/routine-schedule";
import { useThemeColors } from "@/theme/colors";

// Wheel geometry: five rows visible, the middle one is the value.
const ROW = 44;
const VISIBLE = 5;

// One-tap times that suit each part of the day (minutes after midnight).
const PRESETS: Record<Slot, number[]> = {
  morning: [7 * 60, 8 * 60, 9 * 60],
  evening: [20 * 60, 21 * 60, 22 * 60],
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Bottom sheet to set or change a reminder time, drawn the same on Android and iOS: the time in
 * large type, quick picks for that part of the day, and hour / minute (and AM/PM on a 12-hour
 * phone) wheels that snap. "Set reminder" saves; "Remove reminder" appears when one is set.
 * Rendered in place over the screen (not a native modal), so it shares the app's look and motion.
 */
export function ReminderSheet({
  slot,
  initialMinutes,
  canRemove,
  onDone,
  onRemove,
  onClose,
}: {
  slot: Slot;
  initialMinutes: number;
  /** Shows "Remove reminder" (the reminder exists already). */
  canRemove: boolean;
  onDone: (minutes: number) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const uses24h = getCalendars()[0]?.uses24hourClock ?? true;
  // Each sheet keeps to its half of the day: morning is AM, evening is PM. A saved time outside it
  // (from before this rule) starts the sheet on the default instead.
  const pm = slot === "evening";
  const [minutes, setMinutes] = useState(initialMinutes >= 12 * 60 === pm ? initialMinutes : pm ? 20 * 60 : 8 * 60);

  // Android back closes the sheet, not the screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const hour24 = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const setTime = (h24: number, m: number) => setMinutes(((h24 + 24) % 24) * 60 + m);

  // Hours of this half of the day only, so no AM/PM choice is needed: 12, 1…11 on a 12-hour
  // clock; 00–11 or 12–23 on a 24-hour one.
  const hours = uses24h
    ? Array.from({ length: 12 }, (_, i) => i + (pm ? 12 : 0))
    : [12, ...Array.from({ length: 11 }, (_, i) => i + 1)];
  const minuteValues = Array.from({ length: 60 }, (_, i) => i);

  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 50 }} accessibilityViewIsModal>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.duration(200)}
        exiting={reduceMotion ? undefined : FadeOut.duration(180)}
        style={{ position: "absolute", inset: 0, backgroundColor: colors.scrim }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("routineSetup.cancel")}
          style={{ flex: 1 }}
          onPress={onClose}
        />
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : SlideInDown.duration(320).easing(Easing.out(Easing.cubic))}
        exiting={reduceMotion ? undefined : SlideOutDown.duration(220)}
        style={{ position: "absolute", left: 8, right: 8, bottom: insets.bottom + 8 }}
      >
        {/* A solid sheet, not glass: the wheels and numbers need a calm surface to read on. */}
        <View
          className="rounded-[30px] border border-glass-edge/80 px-5 pb-5 pt-3 dark:border-glass-edge/15"
          style={{
            backgroundColor: colors.glassSolid,
            boxShadow: [{ offsetX: 0, offsetY: -6, blurRadius: 30, spreadDistance: -8, color: colors.glassShadow }],
          }}
        >
          <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-foreground-subtle/40" />

          <View className="flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-highlight/80 dark:bg-highlight">
              <SymbolView
                name={
                  slot === "morning" ? { ios: "sun.max", android: "light_mode" } : { ios: "moon", android: "dark_mode" }
                }
                size={19}
                tintColor={colors.mark}
              />
            </View>
            <View className="flex-1">
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.2}
                className="text-left font-sans-semibold text-[17px] text-heading"
              >
                {t(slot === "morning" ? "routineSetup.sheetMorningTitle" : "routineSetup.sheetEveningTitle")}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] text-foreground-muted">
                {t("routineSetup.sheetSubtitle")}
              </Text>
            </View>
          </View>

          {/* The chosen time, large; crossfades as the wheels move. */}
          <Animated.Text
            key={minutes}
            entering={reduceMotion ? undefined : FadeIn.duration(140)}
            maxFontSizeMultiplier={1.1}
            accessibilityLiveRegion="polite"
            className="mt-4 text-center font-display text-[44px] leading-[52px] text-heading"
          >
            {formatTime(minutes)}
          </Animated.Text>

          <View className="mt-3 flex-row justify-center gap-2">
            {PRESETS[slot].map((preset) => {
              const selected = preset === minutes;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setMinutes(preset)}
                >
                  {({ pressed }) => (
                    <View
                      className={`h-9 justify-center rounded-full px-4 ${selected ? "bg-brand dark:bg-mark" : GLASS_LITE}`}
                      style={{ opacity: pressed ? 0.7 : 1 }}
                    >
                      <Text
                        maxFontSizeMultiplier={1.2}
                        className={`font-sans-semibold text-[14px] ${selected ? "text-canvas" : "text-heading"}`}
                      >
                        {formatTime(preset)}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Wheels. Times read left to right in every language, Arabic included. */}
          <View className="mt-4" style={{ height: ROW * VISIBLE }}>
            <View
              pointerEvents="none"
              className={`absolute left-0 right-0 rounded-[14px] ${GLASS_LITE}`}
              style={{ top: ROW * 2, height: ROW }}
            />
            <View style={{ flexDirection: "row", direction: "ltr", justifyContent: "center", gap: 4 }}>
              <Wheel
                values={hours}
                selected={uses24h ? hour24 : hour12}
                format={(h) => (uses24h ? pad(h) : String(h))}
                label={t("routineSetup.sheetHours")}
                onChange={(h) => setTime(uses24h ? h : (h % 12) + (pm ? 12 : 0), minute)}
              />
              <View style={{ height: ROW * VISIBLE, justifyContent: "center" }}>
                <Text className="font-sans-semibold text-[22px] text-heading">:</Text>
              </View>
              <Wheel
                values={minuteValues}
                selected={minute}
                format={pad}
                label={t("routineSetup.sheetMinutes")}
                onChange={(m) => setTime(hour24, m)}
              />
            </View>
          </View>

          <View className="mt-5">
            <PrimaryButton
              label={t("routineSetup.sheetSet")}
              icon={{ ios: "bell", android: "notifications" }}
              onPress={() => onDone(minutes)}
            />
          </View>
          {canRemove && (
            <Pressable accessibilityRole="button" onPress={onRemove} className="mt-2 h-11 items-center justify-center">
              {({ pressed }) => (
                <Text
                  maxFontSizeMultiplier={1.3}
                  className="font-sans-medium text-[15px] text-error"
                  style={{ opacity: pressed ? 0.6 : 1 }}
                >
                  {t("routineSetup.sheetRemove")}
                </Text>
              )}
            </Pressable>
          )}
        </View>
      </Animated.View>
    </View>
  );
}

/**
 * A snapping scroll wheel: the row in the middle band is the value. Rows fade with their distance
 * from the middle (on the UI thread, following the scroll frame by frame); tapping a row scrolls to it. Follows `selected` when it changes from outside
 * (quick picks), without fighting the user's own scrolling.
 */
function Wheel({
  values,
  selected,
  format,
  label,
  onChange,
}: {
  values: number[];
  selected: number;
  format: (value: number) => string;
  label: string;
  onChange: (value: number) => void;
}) {
  const ref = useRef<ScrollView>(null);
  const reduceMotion = useReducedMotion();
  const dragging = useRef(false);
  const index = Math.max(0, values.indexOf(selected));
  // Opening: the wheel starts on its first value and rolls to the chosen one, which shows that it
  // scrolls (with Reduce Motion it starts on the value). Until then, outside changes wait.
  const offset = useSharedValue(reduceMotion ? index * ROW : 0);
  const onScroll = useAnimatedScrollHandler((event) => {
    offset.value = event.contentOffset.y;
  });
  const introduced = useRef(reduceMotion);
  const introStarted = useRef(false);

  const intro = () => {
    if (introStarted.current) return;
    introStarted.current = true;
    if (reduceMotion) {
      ref.current?.scrollTo({ y: index * ROW, animated: false });
      return;
    }
    // After the sheet has slid in; the content must be laid out, or iOS ignores the scroll.
    setTimeout(() => {
      ref.current?.scrollTo({ y: index * ROW, animated: true });
      introduced.current = true;
    }, 380);
  };

  // Scroll to the value when it changes from outside the wheel (quick picks).
  useEffect(() => {
    if (!introduced.current || dragging.current) return;
    ref.current?.scrollTo({ y: index * ROW, animated: true });
  }, [index]);

  const settle = (y: number) => {
    dragging.current = false;
    const i = Math.min(values.length - 1, Math.max(0, Math.round(y / ROW)));
    if (values[i] !== selected) onChange(values[i]);
  };

  return (
    // Fixed-width column, so the wheels sit together in the middle of the sheet.
    <View style={{ width: 74, height: ROW * VISIBLE }}>
      <Animated.ScrollView
        ref={ref}
        accessibilityLabel={label}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingVertical: ROW * 2 }}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        nestedScrollEnabled
        scrollEventThrottle={16}
        onContentSizeChange={intro}
        onScrollBeginDrag={() => {
          dragging.current = true;
          introduced.current = true;
        }}
        onScroll={onScroll}
        // Only a user's own scroll picks a value: Android also reports the end of the app's own
        // scrolls (the opening roll, quick picks), part-way through, which must not change the time.
        onMomentumScrollEnd={(e) => {
          if (dragging.current) settle(e.nativeEvent.contentOffset.y);
        }}
        onScrollEndDrag={(e) => {
          // No fling: the drag ends where it is.
          const v = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(v) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
      >
        {values.map((value, i) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: value === selected }}
            onPress={() => {
              ref.current?.scrollTo({ y: i * ROW, animated: true });
              onChange(value);
            }}
            style={{ height: ROW, alignItems: "center", justifyContent: "center" }}
          >
            <WheelText index={i} offset={offset}>
              {format(value)}
            </WheelText>
          </Pressable>
        ))}
      </Animated.ScrollView>
    </View>
  );
}

/** One wheel value, faded and shrunk with its distance from the middle band. */
function WheelText({ index, offset, children }: { index: number; offset: SharedValue<number>; children: string }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(index * ROW - offset.value) / ROW;
    return {
      opacity: Math.max(0.2, 1 - distance * 0.35),
      transform: [{ scale: Math.max(0.82, 1 - distance * 0.07) }],
    };
  });
  return (
    <Animated.Text maxFontSizeMultiplier={1.1} className="font-sans-semibold text-[22px] text-heading" style={style}>
      {children}
    </Animated.Text>
  );
}
