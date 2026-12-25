import type { ImageSource } from "expo-image";
import { Image } from "@/components/app-image";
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
import { GlassSurface } from "@/components/glass/glass-surface";
import { PulseDots } from "@/components/skeleton/skeleton";
import type { FaceFraming } from "@/lib/face-framing";
import { remoteImages } from "@/lib/remote-images";
import type { SkinProfileDto } from "@/lib/simulation-client";
import { useThemeColors } from "@/theme/colors";

/**
 * Where the AI is: reading the description, applying the user's skin to the face, done, or nothing
 * to show (reading failed: the panel below says what to do).
 */
export type HeroPhase = "reading" | "applying" | "ready" | "quiet";

// Face models are 1094×1438 portraits; framing (where the head is) comes with the catalogue.
const ASPECT = 1438 / 1094;
const DEFAULT_FRAMING = { faceTop: 0.04, faceChin: 0.78, background: "#EAE3D6" };
const RADIUS = 28;
const INSET = 16;
const CORNER = 30;
const STROKE = 2.5;
const GLOW = 56;

/** Signed URLs change daily; the file path (before the query) names the image for the cache. */
const signedSource = (url: string): ImageSource => ({ uri: url, cacheKey: url.split("?")[0] });

/**
 * The chosen face at the top of the skin profile, in a rounded photo card with white scan-frame
 * corners: the head framed whole and as large as the card allows, the photo's own studio color
 * filling any room beside it. While the AI works, a faint line glides down the face and one small
 * glass note at the bottom says what is happening; then the card shows the face (the user's version
 * once their skin is on it), with compare (original vs theirs) and the eye (the whole photo) in the
 * bottom end corner.
 */
export function ProfileHero({
  imagePath,
  framing,
  face,
  phase,
  width,
  height,
  label,
}: {
  imagePath?: string;
  framing: FaceFraming | null;
  face?: SkinProfileDto["face"];
  phase: HeroPhase;
  width: number;
  height: number;
  label: string;
}) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState<"preview" | "compare" | null>(null);

  const originalPath = face?.originalPath ?? imagePath;
  const original: ImageSource | null = originalPath ? { uri: remoteImages.faceModel(originalPath, width) } : null;
  const personalized = face?.status === "ready" && face.url ? signedSource(face.url) : null;
  const working = phase === "reading" || phase === "applying";
  // While the skin is applied, the edit as it takes shape (under the scan line), then the result.
  const preview = phase === "applying" && face?.status === "pending" && face.previewUrl ? signedSource(face.previewUrl) : null;
  const shown = personalized ?? preview ?? original;

  // Full width when the head fits; otherwise smaller, so the whole head (hair to chin) shows with
  // a little air around it, in the photo's own studio color.
  const { faceTop, faceChin, background } = framing ?? DEFAULT_FRAMING;
  const span = faceChin - faceTop;
  const imageHeight = Math.min(width * ASPECT, (height - 36) / span);
  const imageWidth = imageHeight / ASPECT;
  // The head a little above the middle; the photo reaches the card's bottom whenever it can.
  const headTop = (height - span * imageHeight) * 0.42;
  const imageTop = Math.max(height - imageHeight, Math.min(0, headTop - faceTop * imageHeight));
  const image = { position: "absolute", top: imageTop, left: (width - imageWidth) / 2, width: imageWidth, height: imageHeight } as const;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={personalized ? t("skinProfile.yourSkinLabel") : label}
      className="overflow-hidden"
      style={{ width, height, borderRadius: RADIUS, backgroundColor: background, direction: "ltr" }}
    >
      {shown && (
        <Image
          source={shown}
          style={image}
          contentFit="cover"
          // Crossfades from the original to the user's version when it arrives.
          transition={reduceMotion ? 0 : 450}
          cachePolicy="memory-disk"
          priority="high"
        />
      )}
      {/* Hairline rim along the card's edge, and the scan-frame corners (symmetric: the same in RTL). */}
      <View pointerEvents="none" className="absolute inset-0 border border-on-photo/35" style={{ borderRadius: RADIUS }} />
      {(
        [
          { top: INSET, left: INSET, borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: 10 },
          { top: INSET, right: INSET, borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: 10 },
          { bottom: INSET, left: INSET, borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: 10 },
          { bottom: INSET, right: INSET, borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: 10 },
        ] as const
      ).map((corner, i) => (
        <View key={i} pointerEvents="none" className="absolute border-on-photo/90" style={{ width: CORNER, height: CORNER, ...corner }} />
      ))}

      {working && <ScanLine height={height} />}

      {working ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(250)}
          exiting={reduceMotion ? undefined : FadeOut.duration(300)}
          pointerEvents="none"
          className="absolute items-center"
          style={{ left: INSET + 18, right: INSET + 18, bottom: INSET + 12 }}
        >
          <WorkingNote phase={phase} />
        </Animated.View>
      ) : (
        shown && (
          // Inside the bottom corner bracket: compare (once the user's version exists) and the eye.
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(300)}
            className="absolute flex-row items-center gap-2.5"
            style={{ right: INSET + 8, bottom: INSET + 8 }}
          >
            {personalized && <CompareButton label={t("skinProfile.compare")} onPress={() => setOpen("compare")} />}
            <PreviewEyeButton label={t("chooseModel.preview")} onPress={() => setOpen("preview")} />
          </Animated.View>
        )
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

/** One short glass note while the AI works: the step under way, with pulsing dots. */
function WorkingNote({ phase }: { phase: HeroPhase }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  return (
    <GlassSurface tone="photo" radius={999} elevated={false} className="h-10 flex-row items-center gap-2 px-4">
      <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={14} tintColor={colors.mark} />
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.2} numberOfLines={1} className="text-left shrink font-sans-medium text-[13px] text-heading">
        {phase === "reading" ? t("skinProfile.stepReading") : t("skinProfile.stepApplying")}
      </Text>
      <PulseDots size={4} />
    </GlassSurface>
  );
}

/**
 * A fine line of light gliding slowly down the face and back, with a faint glow under it: enough to
 * read as the AI looking, quiet enough not to pull the eye. Still, across the middle, with Reduce Motion.
 */
function ScanLine({ height }: { height: number }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const position = useSharedValue(reduceMotion ? 0.5 : 0.12);

  useEffect(() => {
    if (reduceMotion) return;
    position.set(withRepeat(withTiming(0.82, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(position);
  }, [position, reduceMotion]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: position.get() * height - GLOW / 2 }] }));

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(400)}
      exiting={reduceMotion ? undefined : FadeOut.duration(400)}
      pointerEvents="none"
      style={[{ position: "absolute", left: INSET + 6, right: INSET + 6, top: 0, height: GLOW }, style]}
    >
      <View style={{ flex: 1, opacity: 0.22, experimental_backgroundImage: `linear-gradient(180deg, transparent 0%, ${colors.onPhoto} 50%, transparent 100%)` }} />
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: GLOW / 2 - 0.5,
          height: 1,
          opacity: 0.7,
          experimental_backgroundImage: `linear-gradient(90deg, transparent 0%, ${colors.onPhoto} 20%, ${colors.onPhoto} 80%, transparent 100%)`,
        }}
      />
    </Animated.View>
  );
}
