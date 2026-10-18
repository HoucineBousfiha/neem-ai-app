import { Image, type ImageSource } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { CompareButton, FaceCompare } from "@/components/free-simulation/face-compare";
import { FacePreview, PreviewEyeButton } from "@/components/free-simulation/face-preview";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { remoteImages } from "@/lib/remote-images";
import type { SkinProfileDto } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

// The face model portraits are 1094×1438: shown whole, not cropped.
export const PORTRAIT_ASPECT = 1438 / 1094;

const CORNER = 30;
const INSET = 16;
const STROKE = 2.5;

// Scan-frame corners on physical sides. RTL swaps border sides but not left/right positions, so
// the frame is pinned to LTR below; being symmetric, it looks the same in both directions.
const corners = [
  { top: INSET, left: INSET, borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: 10 },
  { top: INSET, right: INSET, borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: 10 },
  { bottom: INSET, left: INSET, borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: 10 },
  { bottom: INSET, right: INSET, borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: 10 },
] as const;

/** Signed URLs change daily; the file path (before the query) names the image for the cache. */
const signedSource = (url: string): ImageSource => ({ uri: url, cacheKey: url.split("?")[0] });

/**
 * The chosen face, whole, in a rounded card with white scan-frame corners. Once the user's skin
 * has been applied to it (`face`), it shows their version. Until then (the description being read,
 * `reading`, then the face being made) one continuous scan sweeps the face, with one AI message at
 * its center, so the two steps read as a single one. In the bottom end corner: compare (original
 * vs theirs) and the eye (the full photo).
 */
export function FaceFrame({
  imagePath,
  face,
  width,
  label,
  reading = false,
}: {
  /** The face model photo, until the profile (and its face) has loaded. */
  imagePath?: string;
  face?: SkinProfileDto["face"];
  width: number;
  label: string;
  reading?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState<"preview" | "compare" | null>(null);

  const height = Math.round(width * PORTRAIT_ASPECT);
  const originalPath = face?.originalPath ?? imagePath;
  const original: ImageSource | null = originalPath ? { uri: remoteImages.faceModel(originalPath, width) } : null;
  const personalized = face?.status === "ready" && face.url ? signedSource(face.url) : null;
  const shown = personalized ?? original;
  const scanning = reading || face?.status === "pending";

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={personalized ? t("skinProfile.yourSkinLabel") : label}
      className="overflow-hidden rounded-[22px] bg-surface-muted"
      style={{ width, height, direction: "ltr" }}
    >
      {shown && (
        <Image
          source={shown}
          style={{ flex: 1 }}
          contentFit="cover"
          // Crossfades from the original to the user's version when it arrives.
          transition={reduceMotion ? 0 : 450}
          cachePolicy="memory-disk"
        />
      )}
      {/* Hairline glass rim along the photo edge. */}
      <View pointerEvents="none" className="absolute inset-0 rounded-[22px] border border-on-photo/35" />
      {corners.map((corner, i) => (
        <View
          key={i}
          pointerEvents="none"
          className="absolute border-on-photo/90"
          style={{ width: CORNER, height: CORNER, ...corner }}
        />
      ))}

      {scanning && (
        // One element across both steps: the sweep and the message carry on without restarting.
        <>
          <ScanSweep height={height} />
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(250)}
            exiting={reduceMotion ? undefined : FadeOut.duration(350)}
            className="absolute inset-0 items-center justify-center"
            style={{ paddingHorizontal: INSET + 22 }}
            pointerEvents="none"
          >
            <View
              accessibilityLiveRegion="polite"
              className={`max-w-[260px] items-center gap-2 rounded-[22px] px-5 py-4 ${GLASS_LITE}`}
            >
              <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={20} tintColor={colors.mark} />
              <Text
                maxFontSizeMultiplier={1.3}
                className="text-center font-sans-medium text-[14px] leading-[20px] text-heading"
                style={{ writingDirection: "auto" }}
              >
                {t("skinProfile.aiApplying")}
              </Text>
            </View>
          </Animated.View>
        </>
      )}

      {shown && !scanning && (
        // Inside the bottom corner bracket, the eye in the corner and compare just before it. The
        // frame is pinned to LTR, so this is the same corner in every language.
        <View className="absolute flex-row items-center gap-2.5" style={{ right: INSET + 8, bottom: INSET + 8 }}>
          {personalized && <CompareButton label={t("skinProfile.compare")} onPress={() => setOpen("compare")} />}
          <PreviewEyeButton label={t("chooseModel.preview")} onPress={() => setOpen("preview")} />
        </View>
      )}

      <FacePreview
        source={open === "preview" ? shown : null}
        label={personalized ? t("skinProfile.yourSkinLabel") : label}
        onClose={() => setOpen(null)}
      />
      <FaceCompare visible={open === "compare"} original={original} personalized={personalized} onClose={() => setOpen(null)} />
    </View>
  );
}

const BAND = 140;

/**
 * The face being read: a light veil over the photo and a soft band of light with a fine line at
 * its center, sweeping top to bottom. Still (a band across the middle) with Reduce Motion.
 */
function ScanSweep({ height }: { height: number }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const position = useSharedValue(reduceMotion ? 0.5 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    position.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.cubic) }), -1, true));
    return () => cancelAnimation(position);
  }, [position, reduceMotion]);

  const bandStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -BAND / 2 + position.get() * height }],
  }));

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(250)}
      exiting={reduceMotion ? undefined : FadeOut.duration(350)}
      pointerEvents="none"
      style={{ position: "absolute", inset: 0 }}
    >
      <View style={{ position: "absolute", inset: 0, backgroundColor: colors.onPhoto, opacity: 0.12 }} />
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: BAND }, bandStyle]}>
        <View
          style={{
            flex: 1,
            opacity: 0.4,
            experimental_backgroundImage: `linear-gradient(180deg, transparent 0%, ${colors.onPhoto} 50%, transparent 100%)`,
          }}
        />
        <View style={{ position: "absolute", left: 0, right: 0, top: BAND / 2 - 0.75, height: 1.5, backgroundColor: colors.onPhoto, opacity: 0.85 }} />
      </Animated.View>
    </Animated.View>
  );
}
