import type { ImageSource } from "expo-image";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NeemMark } from "@/components/brand/neem-mark";
import { LeafBackdrop } from "@/components/free-simulation/leaf-backdrop";
import { GLASS_LITE } from "@/components/glass/glass-surface";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

import { type JourneyKey, type JourneyState, JourneySteps } from "./journey-steps";
import { ScanOrb } from "./scan-orb";

const SIDE = 22;
// Under this height (iPhone SE, mini) the title tightens and the closing line steps aside.
const COMPACT_HEIGHT = 760;

/**
 * The Preparing screen as drawn (design/ai-simulation-screen: concept 1's layout, face, product and
 * closing line; concept 2's timeline and Notify me capsule). Presentational only: the screen feeds it
 * the run's real state, and the dev preview feeds it samples.
 */
export function PreparingView({
  face,
  faceBlur,
  product,
  steps,
  detail,
  working,
  onGoHome,
  bottom,
}: {
  face: ImageSource | string | null;
  faceBlur?: number;
  product: ImageSource | string | null;
  /** The run's steps; null until the server's first status, so it never shows a step that isn't true. */
  steps: { key: JourneyKey; state: JourneyState }[] | null;
  /** A short line under the step under way (e.g. "1 of 3 days ready"). */
  detail?: string | null;
  /** The AI is still working: the orb sweeps and the timeline shows. */
  working: boolean;
  /** Neem Plus: a way home while the run continues. */
  onGoHome?: () => void;
  /** The Notify me capsule while it runs, or what to do after a failure. */
  bottom: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  // Letter-spacing would break the joins between Arabic letters.
  const tracking = i18n.language.startsWith("ar") ? "" : "tracking-[1.5px]";
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const { width, height } = useWindowDimensions();
  const compact = height < COMPACT_HEIGHT;
  // The orb takes the room left between the text and the timeline, up to the screen's width.
  const [room, setRoom] = useState(0);
  const orb = Math.max(160, Math.min(width - SIDE * 2 - 24, room - 12));

  return (
    <View className="flex-1 bg-canvas">
      <LeafBackdrop />

      <View className="flex-1" style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + (compact ? 10 : 6) }}>
        {/* The Neem lockup (with its tagline, like BrandLockup) at the start; Neem Plus can go home from the end. */}
        <View className="flex-row items-center justify-between" style={{ paddingHorizontal: SIDE }}>
          <View
            className="flex-row items-center gap-2"
            style={{ direction: "ltr" }}
            accessible
            accessibilityLabel={`Neem, ${t("welcome.tagline")}`}
          >
            <NeemMark size={36} />
            <View>
              <Text maxFontSizeMultiplier={1} className="text-left font-sans-semibold text-[18px] leading-[23px] tracking-[1.5px] text-wordmark">
                NEEM
              </Text>
              <Text maxFontSizeMultiplier={1} className={`text-left font-sans-medium text-[8.5px] uppercase text-tagline ${tracking}`}>
                {t("welcome.tagline")}
              </Text>
            </View>
          </View>
          {onGoHome && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("preparing.goHome")} onPress={onGoHome} hitSlop={8}>
              {({ pressed }) => (
                <View className={`h-10 flex-row items-center gap-1.5 rounded-full px-4 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.7 : 1 }}>
                  <SymbolView name={{ ios: "house", android: "home" }} size={15} tintColor={colors.mark} />
                  <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] text-heading">
                    {t("preparing.goHome")}
                  </Text>
                </View>
              )}
            </Pressable>
          )}
        </View>

        <Animated.View entering={motion.rise(60, 14)} style={{ paddingHorizontal: SIDE }}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.15}
            className={`text-left font-sans-semibold text-heading ${compact ? "mt-4 text-[28px] leading-[34px]" : "mt-6 text-[34px] leading-[41px]"}`}
          >
            {t("preparing.headline")}
          </Text>
          <Text maxFontSizeMultiplier={1.25} className="mt-2.5 text-left font-sans text-[15px] leading-[22px] text-foreground-muted">
            {t("preparing.body")}
          </Text>
        </Animated.View>

        {/* The face and the product, as large as the room allows. */}
        <View className="flex-1 items-center justify-center" onLayout={(e) => setRoom(Math.round(e.nativeEvent.layout.height))}>
          {room > 0 && <ScanOrb size={orb} face={face} faceBlur={faceBlur} product={product} label={t("preparing.visualLabel")} active={working} />}
        </View>

        {working && steps && (
          <Animated.View entering={motion.rise(180, 12)} className="mb-5" style={{ paddingHorizontal: SIDE - 6 }}>
            <JourneySteps steps={steps} detail={detail} />
          </Animated.View>
        )}

        <Animated.View entering={motion.rise(260, 12)} className="gap-3" style={{ paddingHorizontal: SIDE - 4 }}>
          {bottom}
        </Animated.View>

        {!compact && (
          // The closing line, with the Neem mark between two hairlines.
          <View className="mt-4 items-center" accessible accessibilityLabel={t("preparing.tagline")}>
            <View className="flex-row items-center gap-3">
              <View className="h-px w-16" style={{ backgroundColor: colors.neonTrack }} />
              <NeemMark size={20} />
              <View className="h-px w-16" style={{ backgroundColor: colors.neonTrack }} />
            </View>
            <Text maxFontSizeMultiplier={1.2} className="mt-1.5 text-center font-sans text-[12px] tracking-[0.6px] text-foreground-muted">
              {t("preparing.tagline")}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
