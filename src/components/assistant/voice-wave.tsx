import { View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";

const BARS = 30;
const MIN = 4;
const MAX = 30;
// A new sample this often, speaking or not, so the wave keeps moving and goes flat in a pause.
const STEP_MS = 70;

/**
 * The live waveform while the user speaks: each microphone level enters at the end and the older
 * ones move toward the start, like a voice recorder, so the bars follow the voice in real time. Runs
 * on the UI thread. The row follows the layout direction, so in Arabic the newest bar is on the left.
 */
export function VoiceWave({ level }: { level: SharedValue<number> }) {
  // Oldest first; a little jitter per bar so speech reads as a voice, not a block.
  const samples = useSharedValue<number[]>(Array.from({ length: BARS }, () => 0));
  const reduceMotion = useReducedMotion();
  const elapsed = useSharedValue(0);

  useFrameCallback((frame) => {
    elapsed.value += frame.timeSincePreviousFrame ?? 0;
    if (elapsed.value < STEP_MS) return;
    elapsed.value = 0;
    const value = level.value;
    const next = samples.value.slice(1);
    next.push(value > 0.02 ? Math.min(1, value * (0.7 + Math.random() * 0.5)) : 0);
    samples.value = next;
  });

  return (
    <View className="h-[36px] flex-1 flex-row items-center justify-between" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: BARS }, (_, i) => (
        <Bar key={i} index={i} samples={samples} still={reduceMotion} />
      ))}
    </View>
  );
}

function Bar({ index, samples, still }: { index: number; samples: SharedValue<number[]>; still: boolean }) {
  const colors = useThemeColors();
  const style = useAnimatedStyle(() => {
    const value = samples.value[index] ?? 0;
    const height = MIN + value * (MAX - MIN);
    // The newest bars are the brightest; older ones fade a little as they move away.
    const opacity = 0.45 + 0.55 * (index / (BARS - 1));
    return { height: still ? height : withTiming(height, { duration: 90 }), opacity };
  });
  return <Animated.View className="w-[3px] rounded-full" style={[{ backgroundColor: colors.mark }, style]} />;
}
