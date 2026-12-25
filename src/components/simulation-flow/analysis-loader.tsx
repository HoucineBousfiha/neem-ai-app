import { useEventListener } from "expo";
import { SymbolView } from "expo-symbols";
import { useVideoPlayer, VideoView } from "expo-video";
import { useColorScheme } from "nativewind";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { remoteImages } from "@/lib/remote-images";
import { useThemeColors } from "@/theme/colors";

// What the screen says while the label is read, one line after another.
const STEPS = ["label", "identify", "ingredients", "actives"] as const;
const STEP_MS = 1900;
// The success clip shows its check by about 3 s; the results never wait longer than this for it.
const SUCCESS_MAX_MS = 3600;
// Portrait-ish card: the clips are square, with room above and below the bottle to crop.
const STAGE_ASPECT = 0.82;

/**
 * The product analysis "loading" step: an illustration of the label being scanned (looped, in the
 * app's light or dark appearance) over a line saying what is happening. The host screen uses
 * `analysisStage` (the videos' background) behind it with its leaf backdrop, and the leaves are
 * drawn again over the video, lined up with the backdrop, so the illustration has no visible frame. When the reading succeeds
 * (`succeeded`), the success clip plays once (the ingredients connect, a check appears), then
 * `onDone`. Reduce Motion shows a still icon and moves on at once.
 */
export function AnalysisLoader({ width, succeeded, onDone }: { width: number; succeeded: boolean; onDone: () => void }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === "dark" ? "dark" : "light";
  const height = Math.round(width * STAGE_ASPECT);
  // Where the video sits on screen, to line the leaves over it up with the screen's backdrop.
  const stage = useRef<View>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);

  const loading = useVideoPlayer(reduceMotion ? null : { uri: remoteImages.analysisVideo("loading", scheme), useCaching: true }, (p) => {
    p.muted = true;
    p.loop = true;
    // Silent: never pause music the user is already playing.
    p.audioMixingMode = "mixWithOthers";
    p.play();
  });
  // Loaded up front, so it starts without a gap when the reading is done.
  const success = useVideoPlayer(reduceMotion ? null : { uri: remoteImages.analysisVideo("success", scheme), useCaching: true }, (p) => {
    p.muted = true;
    p.loop = false;
    p.audioMixingMode = "mixWithOthers";
  });

  // `onDone` once: at the end of the success clip, or after SUCCESS_MAX_MS at the latest.
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  const finished = useRef(false);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    doneRef.current();
  };
  useEventListener(success, "playToEnd", finish);

  useEffect(() => {
    if (!succeeded) return;
    if (reduceMotion) return finish();
    loading.pause();
    success.play();
    const timer = setTimeout(finish, SUCCESS_MAX_MS);
    return () => clearTimeout(timer);
    // Once, when the reading succeeds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [succeeded]);

  // The line under the illustration moves on while the label is read.
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (succeeded) return;
    const timer = setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, [succeeded]);
  const line = succeeded ? t("productAnalysis.steps.done") : t(`productAnalysis.steps.${STEPS[step]}`);

  return (
    <View className="items-center">
      {/* No card: the screen behind is the videos' own background color, so only the bottle shows. */}
      <View
        ref={stage}
        onLayout={() => stage.current?.measureInWindow((x, y) => setOrigin({ x, y }))}
        className="items-center justify-center overflow-hidden"
        style={{ width, height, backgroundColor: colors.analysisStage }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t("productAnalysis.illustrationLabel")}
      >
        {/* Under the videos (and in their place with Reduce Motion). */}
        <SymbolView name={{ ios: "text.viewfinder", android: "document_scanner" }} size={44} tintColor={colors.mark} />
        {!reduceMotion && (
          <>
            <VideoView
              player={loading}
              style={{ position: "absolute", inset: 0 }}
              contentFit="cover"
              nativeControls={false}
              allowsVideoFrameAnalysis={false}
              surfaceType="textureView"
            />
            <VideoView
              player={success}
              style={{ position: "absolute", inset: 0, opacity: succeeded ? 1 : 0 }}
              contentFit="cover"
              nativeControls={false}
              allowsVideoFrameAnalysis={false}
              surfaceType="textureView"
            />
          </>
        )}
        {/* The screen's leaves, continued over the video (the leaves image is clear in the middle). */}
        {origin && (
          <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
            <LeafBackdrop origin={origin} />
          </View>
        )}
      </View>

      <View className="mt-5 h-[52px] items-center" accessibilityLiveRegion="polite">
        <Animated.Text
          key={line}
          entering={reduceMotion ? undefined : FadeIn.duration(260)}
          exiting={reduceMotion ? undefined : FadeOut.duration(160)}
          maxFontSizeMultiplier={1.2}
          className="text-center font-sans-semibold text-[18px] leading-[23px] text-heading"
        >
          {line}
        </Animated.Text>
        <Text maxFontSizeMultiplier={1.3} className="mt-1 text-center font-sans text-[14px] leading-[20px] text-foreground-muted">
          {t("productAnalysis.readingHint")}
        </Text>
      </View>
    </View>
  );
}
