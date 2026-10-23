import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Animated, type GestureResponderEvent, I18nManager, Text, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";

import { dividerFade } from "@/components/divider-fade";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { type FaceGeometry, FrameLayer, Handle } from "@/components/simulation/compare-viewer";
import type { SimulationDto } from "@/lib/simulation-client";
import { lockedTeaser } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

export type CompareMode = "overlay" | "sideBySide";

/** One side of the comparison: its frames (Day 0 → Day 90), locked days and product. */
export type CompareSide = {
  frames: (ImageSource | null)[];
  locked: boolean[];
  product: SimulationDto["product"];
};

const HANDLE_SIZE = 36;
const HANDLE_INSET = 8;
// The chips sit over the hair: the head is placed under this much of the card.
const CHIP_ROOM = 44;
const CHIP_FADE = 0.26;
const A11Y_STEP = 0.1;
const SPRING = { damping: 20, stiffness: 180, mass: 0.8, useNativeDriver: true };

/** The product's name for a chip and screen readers: its name, else its brand, else a plain label. */
export function productTitle(product: SimulationDto["product"], fallback: string) {
  return product.name ?? product.brand ?? fallback;
}

/**
 * Two simulations (usually of the same face), in a rounded card. Overlay: simulation A on the start side of
 * a divider and B on the end side, the divider dragged anywhere across the face (like the
 * simulation's own compare). Side by side: the two faces next to each other. `progress` (0…3)
 * crossfades both sides through the days together. Fills the space it's given.
 */
export function PairCompare({
  a,
  b,
  geometry,
  mode,
  progress,
  day,
}: {
  a: CompareSide;
  b: CompareSide;
  geometry: FaceGeometry;
  mode: CompareMode;
  progress: SharedValue<number>;
  day: number;
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  return (
    <View
      className="flex-1 overflow-hidden rounded-[28px]"
      style={{ backgroundColor: geometry.background }}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      {size &&
        (mode === "overlay" ? (
          <Overlay a={a} b={b} geometry={geometry} progress={progress} day={day} size={size} />
        ) : (
          <SideBySide a={a} b={b} geometry={geometry} progress={progress} day={day} size={size} />
        ))}
    </View>
  );
}

function Overlay({
  a,
  b,
  geometry,
  progress,
  day,
  size: { width, height },
}: {
  a: CompareSide;
  b: CompareSide;
  geometry: FaceGeometry;
  progress: SharedValue<number>;
  day: number;
  size: { width: number; height: number };
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const rtl = I18nManager.isRTL;
  const frame = faceFrame(geometry, width, height, 1.3);
  const nameA = productTitle(a.product, t("history.latestName"));
  const nameB = productTitle(b.product, t("history.latestName"));

  // Divider as a fraction of the width from the start edge: Core Animated with the native driver,
  // like the simulation's compare (CompareViewer), so the drag is painted on the next frame.
  const [split] = useState(() => new Animated.Value(0.5));
  const [a11ySplit, setA11ySplit] = useState(0.5);
  // The card's left edge on screen: touches are read from pageX (locationX follows the layer under
  // the finger, and these slide with the divider).
  const card = useRef<View>(null);
  const originX = useRef(0);

  const toSplit = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.pageX - originX.current;
    return Math.min(1, Math.max(0, rtl ? 1 - x / width : x / width));
  };
  const springTo = (toValue: number) => Animated.spring(split, { toValue, ...SPRING }).start();
  const nudge = (delta: number) => {
    const next = Math.min(1, Math.max(0, a11ySplit + delta));
    setA11ySplit(next);
    springTo(next);
  };

  // Physical x of the divider (transforms don't follow RTL). A is drawn in a full-size clip slid so
  // its edge sits on the divider, the image inside sliding back the other way: transforms only.
  const lineX = split.interpolate({ inputRange: [0, 1], outputRange: rtl ? [width, 0] : [0, width] });
  const clipX = rtl ? lineX : Animated.subtract(lineX, width);
  const edge = Math.min(0.5, (HANDLE_SIZE / 2 + HANDLE_INSET) / width);
  const handleX = split.interpolate({
    inputRange: [0, edge, 1 - edge, 1],
    outputRange: rtl
      ? [width * (1 - edge), width * (1 - edge), width * edge, width * edge]
      : [width * edge, width * edge, width * (1 - edge), width * (1 - edge)],
  });
  // Each side's chip fades out as the divider covers that side.
  const chipA = { opacity: split.interpolate({ inputRange: [0.06, CHIP_FADE], outputRange: [0, 1], extrapolate: "clamp" }) };
  const chipB = { opacity: split.interpolate({ inputRange: [1 - CHIP_FADE, 0.94], outputRange: [1, 0], extrapolate: "clamp" }) };

  return (
    <View
      ref={card}
      style={{ flex: 1 }}
      pointerEvents="box-only"
      onLayout={() => card.current?.measureInWindow((x) => (originX.current = x))}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => springTo(toSplit(e))}
      onResponderMove={(e) => split.setValue(toSplit(e))}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("compare.overlayLabel", { a: nameA, b: nameB, day })}
      accessibilityHint={t("compare.overlayHint")}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(a11ySplit * 100) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? A11Y_STEP : -A11Y_STEP)}
    >
      <FrameStack side={b} progress={progress} style={frame} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", inset: 0, overflow: "hidden", transform: [{ translateX: clipX }] }}>
        <Animated.View
          style={{ position: "absolute", inset: 0, backgroundColor: geometry.background, transform: [{ translateX: Animated.multiply(clipX, -1) }] }}
        >
          <FrameStack side={a} progress={progress} style={frame} />
        </Animated.View>
      </Animated.View>

      {/* The divider: a cream line over a soft dark one, fading in from the top, and its grip near the bottom. */}
      <Animated.View
        pointerEvents="none"
        style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", transform: [{ translateX: Animated.subtract(lineX, width / 2) }] }}
      >
        <View className="absolute top-0 w-[6px] rounded-full" style={{ bottom: 0, opacity: 0.22, experimental_backgroundImage: dividerFade(colors.shadowInk) }} />
        <View className="w-[2px] flex-1" style={{ experimental_backgroundImage: dividerFade(colors.onPhoto) }} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={{ position: "absolute", left: 0, right: 0, bottom: 18, alignItems: "center", transform: [{ translateX: Animated.subtract(handleX, width / 2) }] }}
      >
        <View style={{ width: HANDLE_SIZE, height: HANDLE_SIZE }}>
          <Handle />
        </View>
      </Animated.View>

      <Animated.View pointerEvents="none" className="absolute start-3 top-3" style={[chipA, { maxWidth: width / 2 - 18 }]}>
        <ProductChip label={t("compare.simulationA")} product={a.product} name={nameA} tone="glass" />
      </Animated.View>
      <Animated.View pointerEvents="none" className="absolute end-3 top-3" style={[chipB, { maxWidth: width / 2 - 18 }]}>
        <ProductChip label={t("compare.simulationB")} product={b.product} name={nameB} tone="forest" />
      </Animated.View>
    </View>
  );
}

function SideBySide({
  a,
  b,
  geometry,
  progress,
  day,
  size: { width, height },
}: {
  a: CompareSide;
  b: CompareSide;
  geometry: FaceGeometry;
  progress: SharedValue<number>;
  day: number;
  size: { width: number; height: number };
}) {
  const { t } = useTranslation();
  const column = (width - 2) / 2;
  const frame = faceFrame(geometry, column, height, 1.6);
  const nameA = productTitle(a.product, t("history.latestName"));
  const nameB = productTitle(b.product, t("history.latestName"));

  return (
    <View
      className="flex-1 flex-row gap-[2px] bg-canvas"
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("compare.sideBySideLabel", { a: nameA, b: nameB, day })}
    >
      {[
        { side: a, name: nameA, label: t("compare.simulationA"), tone: "glass" as const },
        { side: b, name: nameB, label: t("compare.simulationB"), tone: "forest" as const },
      ].map(({ side, name, label, tone }) => (
        <View key={label} className="overflow-hidden" style={{ width: column, backgroundColor: geometry.background }}>
          <FrameStack side={side} progress={progress} style={frame} />
          <View pointerEvents="none" className="absolute inset-x-2.5 top-3 items-start">
            <ProductChip label={label} product={side.product} name={name} tone={tone} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Where the head goes in a box: centered under the chips, as large as fits (`scale` × the box width at most). */
function faceFrame(geometry: FaceGeometry, width: number, height: number, scale: number) {
  const span = geometry.chin - geometry.top;
  const imageHeight = Math.min(width * scale * geometry.aspect, (height - CHIP_ROOM - 12) / span);
  const imageWidth = imageHeight / geometry.aspect;
  const center = CHIP_ROOM + (height - CHIP_ROOM) / 2;
  return {
    position: "absolute",
    top: center - ((geometry.top + geometry.chin) / 2) * imageHeight,
    // Symmetric offset: the same in LTR and RTL.
    left: (width - imageWidth) / 2,
    width: imageWidth,
    height: imageHeight,
  } as const;
}

/** One simulation's days stacked: Day 0 below, each later day fading in as `progress` reaches it. */
function FrameStack({ side, progress, style }: { side: CompareSide; progress: SharedValue<number>; style: object }) {
  const teaser = lockedTeaser(side.frames);
  return (
    <>
      {side.frames[0] && <Image source={side.frames[0]} style={style} contentFit="contain" cachePolicy="memory-disk" priority="high" />}
      {side.frames.slice(1).map((source, i) => {
        if (side.locked[i + 1]) return teaser ? <FrameLayer key={i} index={i + 1} source={teaser} progress={progress} style={style} blurred /> : null;
        return source ? <FrameLayer key={i} index={i + 1} source={source} progress={progress} style={style} /> : null;
      })}
    </>
  );
}

/**
 * Which simulation a side shows: the product photo the user took in a ringed circle, "Simulation A"
 * and the product's name, cut short with an ellipsis. B wears forest, so the two sides read apart.
 */
function ProductChip({ label, product, name, tone }: { label: string; product: SimulationDto["product"]; name: string; tone: "glass" | "forest" }) {
  const colors = useThemeColors();
  const forest = tone === "forest";
  return (
    <View
      className={`flex-row items-center gap-2 rounded-full py-1 pe-3.5 ps-1 ${forest ? "" : GLASS_LITE}`}
      style={
        forest
          ? {
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
              boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true }],
            }
          : undefined
      }
    >
      <View className="h-[34px] w-[34px] overflow-hidden rounded-full border-2 border-glass-edge" style={{ backgroundColor: colors.glassSolid }}>
        <Image
          // Signed URL that changes daily: cached under its stable file path.
          source={{ uri: product.imageUrl, cacheKey: product.imageUrl.split("?")[0] }}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={200}
        />
      </View>
      <View className="shrink">
        <Text numberOfLines={1} maxFontSizeMultiplier={1.15} className={`text-left font-sans-semibold text-[13px] leading-[17px] ${forest ? "text-on-brand" : "text-heading"}`}>
          {label}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}
          className={`text-left font-sans text-[12px] leading-[16px] ${forest ? "" : "text-foreground-muted"}`}
          style={forest ? { color: colors.onBrand, opacity: 0.85 } : undefined}
        >
          {name}
        </Text>
      </View>
    </View>
  );
}
