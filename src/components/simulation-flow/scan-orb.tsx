import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { useThemeColors } from "@/theme/colors";

/**
 * The Preparing screen's centerpiece (design/ai-simulation-screen, concept 1): the user's face in a
 * glowing neon ring, a fainter second ring with light points drifting around it, a bright arc
 * sweeping the ring while the AI works, and the product in its own glowing glass bubble, overlapping
 * the lower end of the ring. `size` is the square it fills. Still with Reduce Motion.
 */
export function ScanOrb({
  size,
  face,
  faceBlur = 0,
  product,
  label,
  active = true,
}: {
  size: number;
  face: ImageSource | string | null;
  /** Softens a stand-in photo (the face model's own) until the user's face is ready. */
  faceBlur?: number;
  product: ImageSource | string | null;
  label: string;
  /** Sweeping and drifting while the AI works; still once it has stopped (a failure). */
  active?: boolean;
}) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const moving = active && !reduceMotion;

  // Geometry: the face fills ~68% of the square, its ring hugs it, the outer ring sits further out.
  const face_ = Math.round(size * 0.66);
  const ring = face_ + 18;
  const outer = Math.round(size * 0.9);
  const bubble = Math.round(size * 0.33);
  const center = size / 2;
  // The product bubble's center: on the inner ring, toward the lower end corner (45° down).
  const bubbleOffset = (ring / 2) * Math.SQRT1_2;

  const sweep = useSharedValue(0);
  const drift = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    if (!moving) return;
    sweep.set(withRepeat(withTiming(1, { duration: 3200, easing: Easing.linear }), -1, false));
    drift.set(withRepeat(withTiming(1, { duration: 24000, easing: Easing.linear }), -1, false));
    glow.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [moving, sweep, drift, glow]);

  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sweep.value * 360}deg` }] }));
  const driftStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-drift.value * 360}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.55 + glow.value * 0.45 }));

  const arc = ring / 2 - 1;
  const circumference = 2 * Math.PI * arc;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size }}>
      {/* Soft green halo behind everything. */}
      <Animated.View
        pointerEvents="none"
        className="absolute rounded-full"
        style={[
          {
            left: center - outer / 2,
            top: center - outer / 2,
            width: outer,
            height: outer,
            experimental_backgroundImage: `radial-gradient(circle at 50% 50%, ${colors.neonTrack} 0%, ${colors.neonTrack} 45%, transparent 70%)`,
          },
          glowStyle,
        ]}
      />

      {/* Outer ring, with light points drifting around it. */}
      <Animated.View
        pointerEvents="none"
        className="absolute rounded-full"
        style={[{ left: center - outer / 2, top: center - outer / 2, width: outer, height: outer, borderWidth: 1, borderColor: colors.neonTrack }, driftStyle]}
      >
        {[18, 132, 236].map((deg, i) => {
          const r = outer / 2;
          const a = (deg * Math.PI) / 180;
          const dot = i === 1 ? 6 : 8;
          return (
            <View
              key={deg}
              className="absolute rounded-full"
              style={{
                width: dot,
                height: dot,
                left: r + Math.cos(a) * r - dot / 2,
                top: r + Math.sin(a) * r - dot / 2,
                backgroundColor: colors.neon,
                boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 8, spreadDistance: 1, color: colors.neonGlow }],
              }}
            />
          );
        })}
      </Animated.View>

      {/* Inner neon ring around the face, glowing. */}
      <Animated.View
        pointerEvents="none"
        className="absolute rounded-full"
        style={[
          {
            left: center - ring / 2,
            top: center - ring / 2,
            width: ring,
            height: ring,
            borderWidth: 2,
            borderColor: colors.neon,
            boxShadow: [
              { offsetX: 0, offsetY: 0, blurRadius: 30, spreadDistance: 3, color: colors.neonGlow },
              { offsetX: 0, offsetY: 0, blurRadius: 16, spreadDistance: 0, color: colors.neonGlow, inset: true },
            ],
          },
          glowStyle,
        ]}
      />

      {/* The sweep: a bright arc running round the inner ring while the AI works. */}
      {active && (
        <Animated.View pointerEvents="none" className="absolute" style={[{ left: center - ring / 2, top: center - ring / 2, width: ring, height: ring }, sweepStyle]}>
          <Svg width={ring} height={ring}>
            <Defs>
              <LinearGradient id="sweep" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={colors.neon} stopOpacity="0" />
                <Stop offset="1" stopColor={colors.neon} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Circle
              cx={ring / 2}
              cy={ring / 2}
              r={arc}
              stroke="url(#sweep)"
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${circumference * 0.3} ${circumference}`}
            />
          </Svg>
        </Animated.View>
      )}

      {/* The face. */}
      <View
        className="absolute overflow-hidden rounded-full"
        style={{
          left: center - face_ / 2,
          top: center - face_ / 2,
          width: face_,
          height: face_,
          backgroundColor: colors.studio,
          borderWidth: 2,
          borderColor: colors.glassRim,
        }}
      >
        {face && (
          <Image
            source={face}
            blurRadius={faceBlur}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            // Head and shoulders, centered on the face.
            contentPosition={{ top: "18%", left: "50%" }}
            transition={200}
            priority="high"
            cachePolicy="memory-disk"
          />
        )}
      </View>

      {/* The product, in its own glowing glass bubble on the lower end of the ring. */}
      <View
        className="absolute items-center justify-center rounded-full"
        style={{
          start: center + bubbleOffset - bubble / 2,
          top: center + bubbleOffset - bubble / 2,
          width: bubble,
          height: bubble,
          backgroundColor: colors.glassSolid,
          borderWidth: 1.5,
          borderColor: colors.neon,
          boxShadow: [
            { offsetX: 0, offsetY: 0, blurRadius: 18, spreadDistance: 1, color: colors.neonGlow },
            { offsetX: 0, offsetY: 10, blurRadius: 22, spreadDistance: -8, color: colors.shadow },
          ],
        }}
      >
        <View className="overflow-hidden rounded-full" style={{ width: bubble - 10, height: bubble - 10, backgroundColor: colors.studio }}>
          {product && <Image source={product} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={200} cachePolicy="memory-disk" />}
        </View>
      </View>
    </View>
  );
}
