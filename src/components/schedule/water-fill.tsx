import { useState } from "react";
import { View } from "react-native";
import Animated, { interpolate, type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { useThemeColors } from "@/theme/colors";

/** The waterline's height: a gentle swell, not a cartoon wave. */
const WAVE_H = 10;
/** Swells across the row's width. */
const WAVES = 2;
/** The liquid is glass: the card shows faintly through (alpha as hex), deeper toward the bottom. */
const BODY_ALPHA_TOP = "E0"; // 88 %
const BODY_ALPHA_BOTTOM = "F0"; // 94 %
/** The lighter swell behind the waterline, for depth. */
const BACK_ALPHA = "5C"; // 36 %

/** A sine-like line across `width` (twice the row, so it can drift). */
function waveLine(width: number, swells: number, phase = 0) {
  const half = width / (swells * 2);
  let d = `M0 ${WAVE_H / 2}`;
  for (let x = 0, up = phase === 0; x < width; x += half, up = !up) {
    const crest = up ? 1 : WAVE_H - 1;
    d += ` C${x + half * 0.35} ${crest} ${x + half * 0.65} ${crest} ${x + half} ${WAVE_H / 2}`;
  }
  return d;
}
/** The same line, filled down to the bottom: the water's surface layer. */
const waveBody = (width: number, swells: number, phase = 0) => `${waveLine(width, swells, phase)} L${width} ${WAVE_H} L0 ${WAVE_H} Z`;

/**
 * A task row filling with forest liquid glass as it is ticked: `progress` 0 (empty) to 1 (full)
 * rises from the bottom with a soft waterline (a bright crest, a lighter swell behind it drifting
 * the other way) that leaves through the top, so a ticked row is one forest glass pill: a
 * translucent body, a sheen along its top edge and a hairline rim. The parent clips it to the row's
 * shape and drives `progress`; with `fade` (Reduce Motion) it only fades in, with no movement.
 */
export function WaterFill({ progress, fade }: { progress: SharedValue<number>; fade: boolean }) {
  const colors = useThemeColors();
  const [size, setSize] = useState({ w: 0, h: 0 });

  const waterStyle = useAnimatedStyle(() => {
    if (fade) return { opacity: progress.value, transform: [{ translateY: -WAVE_H }] };
    // From just below the row (empty) to the waterline above its top (full).
    return {
      opacity: progress.value > 0 ? 1 : 0,
      transform: [{ translateY: interpolate(progress.value, [0, 1], [size.h, -WAVE_H]) }],
    };
  });
  // The waterline drifts one row's width over a fill, the swell behind it the other way.
  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [0, -size.w]) }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-size.w, 0]) }],
  }));
  // The glass finish (sheen and rim) settles in as the pill becomes full.
  const glassStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0.7, 1], [0, 1], "clamp") }));

  const wide = size.w * 2;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {size.w > 0 && (
        <>
          <Animated.View style={[{ position: "absolute", top: 0, left: 0, width: size.w, height: size.h + WAVE_H }, waterStyle]}>
            <View style={{ height: WAVE_H }}>
              {/* Behind: a lighter swell, a little higher, out of phase. */}
              <Animated.View style={[{ position: "absolute", top: -3, width: wide, height: WAVE_H }, backStyle]}>
                <Svg width={wide} height={WAVE_H}>
                  <Path d={waveBody(wide, WAVES * 2, 1)} fill={`${colors.ctaForestGlow}${BACK_ALPHA}`} />
                </Svg>
              </Animated.View>
              {/* Front: the waterline, with light caught along its crest. */}
              <Animated.View style={[{ position: "absolute", top: 0, width: wide, height: WAVE_H }, frontStyle]}>
                <Svg width={wide} height={WAVE_H}>
                  <Path d={waveBody(wide, WAVES * 2)} fill={`${colors.ctaForest}${BODY_ALPHA_TOP}`} />
                  <Path d={waveLine(wide, WAVES * 2)} stroke={colors.liquidCrest} strokeWidth={1} fill="none" />
                </Svg>
              </Animated.View>
            </View>
            {/* The body: the primary button's forest gradient, translucent like the rest of the glass. */}
            <View
              style={{
                flex: 1,
                experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest}${BODY_ALPHA_TOP} 0%, ${colors.ctaForestDeep}${BODY_ALPHA_BOTTOM} 100%)`,
              }}
            />
          </Animated.View>

          {/* Full: the pill's glass finish, a sheen along the top edge and a hairline rim. */}
          <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }, glassStyle]}>
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: "48%",
                experimental_backgroundImage: `linear-gradient(180deg, ${colors.liquidSheen} 0%, transparent 100%)`,
              }}
            />
            <View
              className="rounded-[18px]"
              style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderWidth: 1, borderColor: colors.liquidRim }}
            />
          </Animated.View>
        </>
      )}
    </View>
  );
}
