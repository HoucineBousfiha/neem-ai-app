import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  I18nManager,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import Reanimated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import { dividerFade } from "@/components/divider-fade";
import { GlassSurface, GLASS_LITE } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";
import { LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

// Source faces: 1024×1229 transparent PNGs, aligned pixel for pixel.
export const FACE_ASPECT = 1229 / 1024;
// Measured on the source images, as fractions of their height: top of the hair and the chin.
export const FACE_TOP = 0.11;
export const FACE_CHIN = 0.76;

const HANDLE_SIZE = 30;
const LABEL_GAP = 8;
const LABEL_BOX = 96;
// How far the divider travels, from the start edge (keeps the handle and its labels on screen).
const MIN_SPLIT = 0.25;
const MAX_SPLIT = 0.75;
const A11Y_STEP = 0.1;
const SPRING = {
  damping: 20,
  stiffness: 180,
  mass: 0.8,
  useNativeDriver: true,
};

export type FaceLayout = {
  /** Screen size. */
  width: number;
  height: number;
  /** Face image frame, centered horizontally. */
  imageWidth: number;
  imageTop: number;
  /** Vertical span of the divider. */
  lineTop: number;
  lineBottom: number;
};

/**
 * Full-screen before/after compare: Day 0 on the start side of the divider, the selected day
 * on the end side, so in RTL the timeline still reads from the start edge. Dragging anywhere on
 * the face moves the divider. `progress` (0…3) crossfades the end side between the frames.
 */
export function CompareViewer({
  layout,
  progress,
  day,
}: {
  layout: FaceLayout;
  progress: SharedValue<number>;
  /** The day nearest to `progress`, for labels and screen readers. */
  day: number;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const rtl = I18nManager.isRTL;
  const { width, imageWidth, imageTop, lineTop, lineBottom } = layout;
  const imageHeight = imageWidth * FACE_ASPECT;

  // Divider position as a fraction of the width, measured from the start edge. Core Animated with
  // the native driver, exactly like the welcome compare (BeforeAfterPreview): setValue on every
  // move reaches the screen on the next frame. (A Reanimated value set from JS each move was only
  // painted on the next React render, so the drag looked frozen.)
  const [split] = useState(() => new Animated.Value(0.5));
  const [a11ySplit, setA11ySplit] = useState(0.5);

  // Plain responder system, as in the welcome compare. It never refuses to hand a touch over: a
  // responder left stale (e.g. by a reload mid-touch) that refuses would block every later touch.
  // Position from pageX, not locationX: locationX is measured against whichever layer is under
  // the finger, and the layers here slide with the divider. The viewer spans the full screen
  // width from x = 0, so pageX is the position in it.
  const toSplit = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.pageX;
    const fromStart = rtl ? 1 - x / width : x / width;
    return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, fromStart));
  };
  const springTo = (toValue: number) =>
    Animated.spring(split, { toValue, ...SPRING }).start();
  // Touching the face springs the divider there; dragging then follows the finger.
  const onTouchStart = (e: GestureResponderEvent) => springTo(toSplit(e));
  const onTouchMove = (e: GestureResponderEvent) => split.setValue(toSplit(e));

  // Physical x of the divider (transforms don't follow RTL, so convert here).
  const lineX = split.interpolate({
    inputRange: [0, 1],
    outputRange: rtl ? [width, 0] : [0, width],
  });
  // Day 0 is drawn in a full-size clip slid so its edge sits on the divider; the image inside
  // slides back the other way. Transforms only: no re-layout per frame.
  const clipX = rtl ? lineX : Animated.subtract(lineX, width);
  const clipStyle = { transform: [{ translateX: clipX }] };
  const day0Style = {
    transform: [{ translateX: Animated.multiply(clipX, -1) }],
  };
  const dividerStyle = {
    transform: [{ translateX: Animated.subtract(lineX, width / 2) }],
  };

  // Days 30 and 60 are blends of the Day 0 and Day 90 faces until generated frames exist.
  const day90Style = useAnimatedStyle(() => ({
    opacity: progress.get() / LAST_FRAME,
  }));
  // Nothing to compare on Day 0: the divider fades in as the timeline moves away from it.
  const dividerFadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.05, 0.5], [0, 1], "clamp"),
  }));

  const nudge = (delta: number) => {
    const next = Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, a11ySplit + delta));
    setA11ySplit(next);
    springTo(next);
  };

  const imageFrame = {
    position: "absolute",
    top: imageTop,
    // Symmetric offset: the same in LTR and RTL.
    left: (width - imageWidth) / 2,
    width: imageWidth,
    height: imageHeight,
  } as const;

  return (
    <View
      style={{ position: "absolute", inset: 0 }}
      pointerEvents="box-only"
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={onTouchStart}
      onResponderMove={onTouchMove}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("simulation.compareLabel", { day })}
      accessibilityHint={t("simulation.compareHint", { day })}
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round((1 - a11ySplit) * 100),
      }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        nudge(e.nativeEvent.actionName === "increment" ? -A11Y_STEP : A11Y_STEP)
      }
    >
      {/* Warm studio backdrop behind the transparent faces, with a soft light behind the head. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          experimental_backgroundImage: `radial-gradient(circle at 50% 38%, ${colors.studio} 0%, ${colors.studio} 30%, ${colors.studioDeep} 100%)`,
        }}
      />

      <Image
        source={remoteImages.simulationDay0(imageWidth)}
        style={imageFrame}
        contentFit="contain"
        cachePolicy="memory-disk"
        priority="high"
      />
      <Reanimated.View pointerEvents="none" style={[imageFrame, day90Style]}>
        <Image
          source={remoteImages.simulationDay90(imageWidth)}
          style={{ flex: 1 }}
          contentFit="contain"
          cachePolicy="memory-disk"
          priority="high"
        />
      </Reanimated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", inset: 0, overflow: "hidden" },
          clipStyle,
        ]}
      >
        <Animated.View style={[{ position: "absolute", inset: 0 }, day0Style]}>
          <Image
            source={remoteImages.simulationDay0(imageWidth)}
            style={imageFrame}
            contentFit="contain"
            cachePolicy="memory-disk"
            priority="high"
          />
        </Animated.View>
      </Animated.View>

      <Reanimated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            top: lineTop,
            left: 0,
            right: 0,
            height: lineBottom - lineTop,
          },
          dividerFadeStyle,
        ]}
      >
        <Animated.View
          style={[{ flex: 1, alignItems: "center" }, dividerStyle]}
        >
          {/* Soft dark line under the cream one keeps it visible over the pale backdrop. Both fade in
              from nothing at the top (a boxShadow would run the full height and show above the fade). */}
          <View
            className="absolute top-0 w-[6px] rounded-full"
            style={{
              bottom: HANDLE_SIZE / 2,
              opacity: 0.22,
              experimental_backgroundImage: dividerFade(colors.shadowInk),
            }}
          />
          <View
            className="w-[2px] flex-1"
            style={{
              marginBottom: HANDLE_SIZE / 2,
              experimental_backgroundImage: dividerFade(colors.onPhoto),
            }}
          />
          <View
            style={{
              position: "absolute",
              bottom: 0,
              width: HANDLE_SIZE,
              height: HANDLE_SIZE,
            }}
          >
            <Handle />
            <SideLabel label={t("simulation.day", { day: 0 })} side="start" />
            <SideLabel label={t("simulation.day", { day })} side="end" />
          </View>
        </Animated.View>
      </Reanimated.View>
    </View>
  );
}

/** Round glass grip on the divider with a pair of chevrons (symmetric, so no RTL flip needed). */
function Handle() {
  const colors = useThemeColors();
  return (
    <GlassSurface
      radius={HANDLE_SIZE / 2}
      className="flex-1 flex-row items-center justify-center"
    >
      <SymbolView
        name={{ ios: "chevron.left", android: "chevron_left" }}
        weight="bold"
        size={9}
        tintColor={colors.mark}
      />
      <SymbolView
        name={{ ios: "chevron.right", android: "chevron_right" }}
        weight="bold"
        size={9}
        tintColor={colors.mark}
      />
    </GlassSurface>
  );
}

/** Small glass label beside the handle: which day each side of the divider shows. */
function SideLabel({ label, side }: { label: string; side: "start" | "end" }) {
  return (
    // A wide box past the handle (logical offsets: in RTL the Day 0 label moves right with the start
    // side), with the pill hugging the handle's edge of it.
    <View
      className="absolute"
      style={{
        top: (HANDLE_SIZE - 24) / 2,
        width: LABEL_BOX,
        alignItems: side === "start" ? "flex-end" : "flex-start",
        ...(side === "start"
          ? { end: HANDLE_SIZE + LABEL_GAP }
          : { start: HANDLE_SIZE + LABEL_GAP }),
      }}
    >
      <View
        className={`h-[24px] items-center justify-center rounded-full px-2.5 ${GLASS_LITE}`}
      >
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          className="font-sans-medium text-[12px] text-heading"
        >
          {label}
        </Text>
      </View>
    </View>
  );
}
