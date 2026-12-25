import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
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
import { PulseDots } from "@/components/skeleton/skeleton";
import type { FaceFraming } from "@/lib/face-framing";
import { DAYS, LOCKED_BLUR, lockedTeaser } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

/**
 * Where the head sits in a face model's photos (Day 0 and its generated frames share the framing):
 * height/width, and the top of the hair and the chin as fractions of the height.
 */
export type FaceGeometry = { aspect: number; top: number; chin: number; background: string };

export function faceGeometry(framing: FaceFraming): FaceGeometry {
  return { aspect: framing.height / framing.width, top: framing.faceTop, chin: framing.faceChin, background: framing.background };
}

const HANDLE_SIZE = 30;
const LABEL_GAP = 8;
const LABEL_BOX = 96;
// The divider travels edge to edge, so either day can be seen whole. The handle stops this far
// inside the screen edge, and each day's label fades out as the divider reaches its side.
const MIN_SPLIT = 0;
const MAX_SPLIT = 1;
const HANDLE_INSET = 6;
const LABEL_FADE = 0.24;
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
 * the face moves the divider. `progress` (0…3) crossfades the end side between the frames:
 * `frames[0]` is the untouched Day 0 photo, `frames[1…3]` Days 30, 60 and 90 (null until generated).
 * Days in `locked` (Neem Plus) show the last day there is, heavily blurred.
 */
export function CompareViewer({
  layout,
  progress,
  day,
  frames,
  locked,
  generating = true,
  geometry,
}: {
  layout: FaceLayout;
  progress: SharedValue<number>;
  /** The day nearest to `progress`, for labels and screen readers. */
  day: number;
  frames: (ImageSource | null)[];
  locked?: boolean[];
  /** A run is making frames: a missing day says so (otherwise it is locked or failed). */
  generating?: boolean;
  geometry: FaceGeometry;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const rtl = I18nManager.isRTL;
  const { width, imageWidth, imageTop, lineTop, lineBottom } = layout;
  const imageHeight = imageWidth * geometry.aspect;
  // The nearest day's frame is still being generated: say so over the face.
  const dayIndex = DAYS.indexOf(day as (typeof DAYS)[number]);
  const pending = generating && frames[dayIndex] === null && !locked?.[dayIndex];
  const teaser = lockedTeaser(frames);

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
  // The handle follows the line but stays on screen at the edges.
  const edge = Math.min(0.5, (HANDLE_SIZE / 2 + HANDLE_INSET) / width);
  const handleX = split.interpolate({
    inputRange: [0, edge, 1 - edge, 1],
    outputRange: rtl
      ? [width * (1 - edge), width * (1 - edge), width * edge, width * edge]
      : [width * edge, width * edge, width * (1 - edge), width * (1 - edge)],
  });
  const handleStyle = { transform: [{ translateX: Animated.subtract(handleX, width / 2) }] };
  // Day 0's label sits on the start side of the handle, the other day's on the end side.
  const startLabelStyle = {
    opacity: split.interpolate({ inputRange: [0.06, LABEL_FADE], outputRange: [0, 1], extrapolate: "clamp" }),
  };
  const endLabelStyle = {
    opacity: split.interpolate({ inputRange: [1 - LABEL_FADE, 0.94], outputRange: [1, 0], extrapolate: "clamp" }),
  };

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
      {/* The photos' own studio background, carried past their edges so the face fills the screen. */}
      <View pointerEvents="none" style={{ position: "absolute", inset: 0, backgroundColor: geometry.background }} />

      {frames[0] && (
        <Image source={frames[0]} style={imageFrame} contentFit="contain" cachePolicy="memory-disk" priority="high" />
      )}
      {frames.slice(1).map((source, i) => {
        if (locked?.[i + 1]) {
          return teaser ? <FrameLayer key={i} index={i + 1} source={teaser} progress={progress} style={imageFrame} blurred /> : null;
        }
        return source ? <FrameLayer key={i} index={i + 1} source={source} progress={progress} style={imageFrame} /> : null;
      })}

      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", inset: 0, overflow: "hidden" },
          clipStyle,
        ]}
      >
        <Animated.View style={[{ position: "absolute", inset: 0, backgroundColor: geometry.background }, day0Style]}>
          {frames[0] && (
            <Image source={frames[0]} style={imageFrame} contentFit="contain" cachePolicy="memory-disk" priority="high" />
          )}
        </Animated.View>
      </Animated.View>

      {pending && (
        <View pointerEvents="none" className="absolute items-center" style={{ left: 0, right: 0, top: imageTop + imageHeight * 0.42 }}>
          <View className={`flex-row items-center gap-2 rounded-full px-4 py-2 ${GLASS_LITE}`}>
            <PulseDots />
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[13px] text-heading">
              {t("simulation.generatingDay", { day })}
            </Text>
          </View>
        </View>
      )}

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
          style={[{ position: "absolute", inset: 0, alignItems: "center" }, dividerStyle]}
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
        </Animated.View>
        <Animated.View style={[{ position: "absolute", inset: 0, alignItems: "center" }, handleStyle]}>
          <View
            style={{
              position: "absolute",
              bottom: 0,
              width: HANDLE_SIZE,
              height: HANDLE_SIZE,
            }}
          >
            <Handle />
            <SideLabel label={t("simulation.day", { day: 0 })} side="start" style={startLabelStyle} />
            <SideLabel label={t("simulation.day", { day })} side="end" style={endLabelStyle} />
          </View>
        </Animated.View>
      </Reanimated.View>
    </View>
  );
}

/**
 * One generated day over the ones before it: fully shown from its own index on, fading in over the
 * last stretch before it, so dragging between two days crossfades exactly those two frames.
 * Also stacks each side of the compare between two simulations.
 */
export function FrameLayer({
  index,
  source,
  progress,
  style,
  blurred = false,
}: {
  index: number;
  source: ImageSource;
  progress: SharedValue<number>;
  style: object;
  /** A locked day: the teaser, blurred. */
  blurred?: boolean;
}) {
  const layerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [index - 1, index], [0, 1], "clamp"),
  }));
  return (
    <Reanimated.View pointerEvents="none" style={[style, layerStyle]}>
      <Image
        source={source}
        style={{ flex: 1 }}
        contentFit="contain"
        cachePolicy="memory-disk"
        priority="high"
        blurRadius={blurred ? LOCKED_BLUR.full : undefined}
      />
    </Reanimated.View>
  );
}

/** Round glass grip on the divider with a pair of chevrons (symmetric, so no RTL flip needed). */
export function Handle() {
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
function SideLabel({ label, side, style }: { label: string; side: "start" | "end"; style: object }) {
  return (
    // A wide box past the handle (logical offsets: in RTL the Day 0 label moves right with the start
    // side), with the pill hugging the handle's edge of it.
    <Animated.View
      className="absolute"
      style={[style, {
        top: (HANDLE_SIZE - 24) / 2,
        width: LABEL_BOX,
        alignItems: side === "start" ? "flex-end" : "flex-start",
        ...(side === "start"
          ? { end: HANDLE_SIZE + LABEL_GAP }
          : { start: HANDLE_SIZE + LABEL_GAP }),
      }]}
    >
      <View
        className={`h-[24px] items-center justify-center rounded-full px-2.5 ${GLASS_LITE}`}
      >
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          className="text-left font-sans-medium text-[12px] text-heading"
        >
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}
