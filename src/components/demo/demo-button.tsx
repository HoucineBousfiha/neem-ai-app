import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { GlassSurface } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";
import { usePressScale } from "@/theme/motion";

import { DEMO_SECONDS } from "./demo-html";

const ICON = 18;
// "0:37", like a video's running time.
const RUNNING_TIME = `${Math.floor(DEMO_SECONDS / 60)}:${String(DEMO_SECONDS % 60).padStart(2, "0")}`;

/**
 * Quiet glass capsule that opens the "How Neem works" tour: a secondary action, so it stays glass
 * and small next to the forest call to action. With `beckon` (Welcome), it reads as a short video:
 * its running time after the label, and a soft ring pulsing out of the play icon every few seconds.
 */
export function DemoButton({
  label,
  hint,
  height = 36,
  beckon = false,
}: {
  label: string;
  hint?: string;
  height?: number;
  beckon?: boolean;
}) {
  const colors = useThemeColors();
  const press = usePressScale(0.95);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={8}
      onPress={() => router.push("/demo")}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={press.style}>
        <GlassSurface radius={height / 2} className="flex-row items-center gap-1.5 pe-3.5 ps-2.5" style={{ height }}>
          <View style={{ width: ICON, height: ICON }}>
            {beckon && <PulseRing color={colors.mark} />}
            <SymbolView name={{ ios: "play.circle.fill", android: "play_circle" }} size={ICON} tintColor={colors.mark} />
          </View>
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[14px] text-heading">
            {label}
          </Text>
          {beckon && (
            <Text
              maxFontSizeMultiplier={1.3}
              importantForAccessibility="no"
              className="text-left font-sans text-[13px] text-foreground-muted"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {RUNNING_TIME}
            </Text>
          )}
        </GlassSurface>
      </Animated.View>
    </Pressable>
  );
}

/** A ring easing out of the play icon and fading, then a rest: noticed, never insistent. */
function PulseRing({ color }: { color: string }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    // First pulse once Welcome has settled in, then one every ~3.6 s.
    progress.set(
      withDelay(
        1400,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) }),
            withTiming(0, { duration: 0 }),
            withTiming(0, { duration: 2200 }),
          ),
          -1,
        ),
      ),
    );
  }, [progress, reduceMotion]);

  const ring = useAnimatedStyle(() => ({
    opacity: progress.get() === 0 ? 0 : 0.55 * (1 - progress.get()),
    transform: [{ scale: 1 + progress.get() * 0.85 }],
  }));

  if (reduceMotion) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", inset: 0, borderRadius: ICON / 2, borderWidth: 1.5, borderColor: color },
        ring,
      ]}
    />
  );
}
