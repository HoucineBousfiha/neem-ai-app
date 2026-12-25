import MaskedView from "@react-native-masked-view/masked-view";
import { Image } from "@/components/app-image";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  I18nManager,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";

import { dividerFade } from "@/components/divider-fade";
import { GlassSurface } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

// Source images: two 1024×1229 faces (Day 0 and Day 90) aligned pixel for pixel.
const ASPECT = 1229 / 1024;
// Overlay anchors measured on the source images, as fractions of their width/height.
const PILL_CENTER_Y = 0.613;
// Pills overlap their connector slightly so both sit evenly inset from the screen edges.
const DAY0_CONNECTOR_START = 0.219;
const DAY90_CONNECTOR_START = 0.786;
// Connector dots on each cheek, from the start edge.
const DAY0_DOT_X = 0.337;
const DAY90_DOT_X = 0.663;
const BRACKET_TOP = 0.198;
const BRACKET_INSET = 0.135;
// The divider runs from above the hair down behind the call to action; the handle sits on the neck.
const DIVIDER_TOP = 0.02;
const HANDLE_Y = 0.8;
const HANDLE_SIZE = 40;
// How far the divider can travel, from the start edge (keeps the handle on screen).
const MIN_SPLIT = 0.12;
const MAX_SPLIT = 0.88;
const A11Y_STEP = 0.1;

const SPRING = {
  damping: 20,
  stiffness: 180,
  mass: 0.8,
  useNativeDriver: true,
};

/**
 * Day 0 / Day 90 face compare with a draggable divider: Day 0 on the start side of the
 * line, Day 90 on the end side, so in RTL the timeline still reads from the start edge.
 */
export function BeforeAfterPreview() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const viewport = useWindowDimensions();
  const [height, setHeight] = useState(0);

  const width = Math.min(viewport.width * 0.9, height / ASPECT);
  const onLayout = (e: LayoutChangeEvent) =>
    setHeight(e.nativeEvent.layout.height);

  // Divider position as a fraction of the width, measured from the start edge. Core Animated with
  // the native driver: the divider and clip transforms update on the UI thread.
  const [split] = useState(() => new Animated.Value(0.5));
  // Last position set from VoiceOver/TalkBack, so the announced value stays in step.
  const [a11ySplit, setA11ySplit] = useState(0.5);
  const rtl = I18nManager.isRTL;
  const laidOut = width > 0;

  // One gentle sweep on arrival so people notice the face can be compared (skipped with Reduce Motion).
  useEffect(() => {
    if (!laidOut) return;
    let sweep: Animated.CompositeAnimation | undefined;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (reduceMotion || cancelled) return;
      const to = (toValue: number, duration: number) =>
        Animated.timing(split, {
          toValue,
          duration,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        });
      sweep = Animated.sequence([
        Animated.delay(700),
        to(0.32, 650),
        to(0.68, 900),
        to(0.5, 650),
      ]);
      sweep.start();
    });
    return () => {
      cancelled = true;
      sweep?.stop();
    };
  }, [laidOut, split]);

  // locationX is relative to the frame: its children don't take touches (pointerEvents "box-only").
  const toSplit = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX;
    const fromStart = rtl ? 1 - x / width : x / width;
    return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, fromStart));
  };
  const springTo = (toValue: number) =>
    Animated.spring(split, { toValue, ...SPRING }).start();
  // Touching the face jumps the divider there with a spring; dragging then follows the finger.
  const onTouchStart = (e: GestureResponderEvent) => springTo(toSplit(e));
  const onTouchMove = (e: GestureResponderEvent) => split.setValue(toSplit(e));

  // Physical x of the divider (transforms don't follow RTL, so convert here).
  const lineX = split.interpolate({
    inputRange: [0, 1],
    outputRange: rtl ? [width, 0] : [0, width],
  });
  // Day 0 is drawn in a full-size clip view slid so its edge sits on the divider; the image
  // inside slides back the other way, so only the clip moves. Transforms only: no re-layout per frame.
  const clipX = rtl ? lineX : Animated.subtract(lineX, width);
  const clipStyle = { transform: [{ translateX: clipX }] };
  const day0Style = {
    transform: [{ translateX: Animated.multiply(clipX, -1) }],
  };
  const dividerStyle = {
    transform: [{ translateX: Animated.subtract(lineX, width / 2) }],
  };

  const nudge = (delta: number) => {
    const next = Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, a11ySplit + delta));
    setA11ySplit(next);
    springTo(next);
  };

  return (
    <View className="flex-1 items-center justify-end" onLayout={onLayout}>
      {laidOut && (
        <View
          style={{ width, height: width * ASPECT }}
          pointerEvents="box-only"
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={onTouchStart}
          onResponderMove={onTouchMove}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("welcome.previewLabel")}
          accessibilityHint={t("welcome.previewHint")}
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round((1 - a11ySplit) * 100),
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) =>
            nudge(
              e.nativeEvent.actionName === "increment" ? -A11Y_STEP : A11Y_STEP,
            )
          }
        >
          {/* Alpha mask fades the shoulders and divider out behind the call to action, over any background. */}
          <MaskedView
            style={{ position: "absolute", inset: 0 }}
            maskElement={
              <View
                style={{
                  flex: 1,
                  experimental_backgroundImage: `linear-gradient(to bottom, ${colors.canvas} 0%, ${colors.canvas} 91%, ${colors.canvas}00 99%)`,
                }}
              />
            }
          >
            <Image
              source={remoteImages.welcomeFaceDay90(viewport)}
              style={{ position: "absolute", inset: 0 }}
              contentFit="contain"
              cachePolicy="memory-disk"
              priority="high"
            />
            <Animated.View
              style={[
                { position: "absolute", inset: 0, overflow: "hidden" },
                clipStyle,
              ]}
            >
              <Animated.View
                style={[{ position: "absolute", inset: 0 }, day0Style]}
              >
                <Image
                  source={remoteImages.welcomeFaceDay0(viewport)}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                  priority="high"
                />
              </Animated.View>
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: "absolute",
                  inset: 0,
                  top: `${DIVIDER_TOP * 100}%`,
                  alignItems: "center",
                },
                dividerStyle,
              ]}
            >
              <View
                className="h-full w-[2px]"
                // Fades in from nothing above the hair (no visible tip), solid from the forehead down.
                style={{
                  experimental_backgroundImage: dividerFade(colors.onPhoto),
                }}
              />
            </Animated.View>
          </MaskedView>

          <Connector from={DAY0_CONNECTOR_START - 0.02} to={DAY0_DOT_X} />
          <Connector from={DAY90_DOT_X} to={DAY90_CONNECTOR_START + 0.02} />
          <Dot at={DAY0_DOT_X} />
          <Dot at={DAY90_DOT_X} />

          <Bracket side="start" />
          <Bracket side="end" />

          <DayPill
            label={t("welcome.day0")}
            variant="before"
            edge={{ end: `${(1 - DAY0_CONNECTOR_START) * 100}%` }}
          />
          <DayPill
            label={t("welcome.day90")}
            variant="after"
            edge={{ start: `${DAY90_CONNECTOR_START * 100}%` }}
          />

          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                start: 0,
                end: 0,
                top: `${HANDLE_Y * 100}%`,
                marginTop: -HANDLE_SIZE / 2,
                alignItems: "center",
              },
              dividerStyle,
            ]}
          >
            <Handle />
          </Animated.View>
        </View>
      )}
    </View>
  );
}

/** Round glass grip on the divider with a pair of chevrons (symmetric, so no RTL flip needed). */
function Handle() {
  const colors = useThemeColors();
  return (
    <GlassSurface
      radius={HANDLE_SIZE / 2}
      className="flex-row items-center justify-center"
      style={{ width: HANDLE_SIZE, height: HANDLE_SIZE }}
    >
      <SymbolView
        name={{ ios: "chevron.left", android: "chevron_left" }}
        weight="semibold"
        size={11}
        tintColor={colors.mark}
      />
      <SymbolView
        name={{ ios: "chevron.right", android: "chevron_right" }}
        weight="semibold"
        size={11}
        tintColor={colors.mark}
      />
    </GlassSurface>
  );
}

/** Horizontal line between two x positions (fractions of the image width, from the start edge). */
function Connector({ from, to }: { from: number; to: number }) {
  return (
    <View
      pointerEvents="none"
      className="absolute h-[1.5px] bg-mark"
      style={{
        top: `${PILL_CENTER_Y * 100}%`,
        marginTop: -0.75,
        start: `${from * 100}%`,
        width: `${(to - from) * 100}%`,
      }}
    />
  );
}

/** Anchor dot on the cheek at the end of a connector. */
function Dot({ at }: { at: number }) {
  return (
    <View
      pointerEvents="none"
      className="absolute h-[9px] w-[9px] rounded-full border border-on-photo bg-mark"
      style={{
        top: `${PILL_CENTER_Y * 100}%`,
        marginTop: -4.5,
        start: `${at * 100}%`,
        marginStart: -4.5,
      }}
    />
  );
}

function Bracket({ side }: { side: "start" | "end" }) {
  const inset = `${BRACKET_INSET * 100}%` as const;
  return (
    <View
      pointerEvents="none"
      className="absolute h-[30px] w-[26px] border-t-2 border-mark"
      // Logical border props in style: NativeWind maps border-s/border-e to physical sides.
      style={{
        top: `${BRACKET_TOP * 100}%`,
        [side]: inset,
        ...(side === "start"
          ? { borderStartWidth: 2, borderTopStartRadius: 10 }
          : { borderEndWidth: 2, borderTopEndRadius: 10 }),
      }}
    />
  );
}

type Edge = { start: `${number}%` } | { end: `${number}%` };

function DayPill({
  label,
  variant,
  edge,
}: {
  label: string;
  variant: "before" | "after";
  edge: Edge;
}) {
  return (
    // Glass labels floating over the photo; Day 0 keeps a sage wash so the two days stay distinct.
    <GlassSurface
      pointerEvents="none"
      radius={15}
      className="absolute h-[30px] min-w-[76px] items-center justify-center px-3.5"
      style={[{ top: `${PILL_CENTER_Y * 100}%`, marginTop: -15 }, edge]}
    >
      {variant === "before" && (
        <View className="absolute inset-0 rounded-full bg-accent/30 dark:bg-highlight/60" />
      )}
      <Text className="text-left font-sans text-[15px] text-foreground">{label}</Text>
    </GlassSurface>
  );
}
