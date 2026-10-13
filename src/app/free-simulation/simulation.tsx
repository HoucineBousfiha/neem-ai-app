import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Text, useWindowDimensions, View } from "react-native";
import {
  Easing,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { GlassIconButton } from "@/components/glass/glass-icon-button";
import { GlassSurface } from "@/components/glass/glass-surface";
import { CompareViewer, FACE_ASPECT, FACE_CHIN, FACE_TOP, type FaceLayout } from "@/components/simulation/compare-viewer";
import { DaySlider, SNAP_SPRING } from "@/components/simulation/day-slider";
import { MoreMenu } from "@/components/simulation/more-menu";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { useFreeSimulationDraft } from "@/lib/free-simulation-draft";
import { DAYS, LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

// Opened from a link or after a reload there is no history: go to the previous step instead.
const goBack = () => (router.canGoBack() ? router.back() : router.replace("/free-simulation/scan-product"));

const HEADER_HEIGHT = 44;
const SIDE_PADDING = 16;
// The face is drawn wider than the screen so it fills it like the design (ears near the edges).
const FACE_SCALE = 1.36;
// Slider card + call to action, until measured.
const PANEL_ESTIMATE = 156;

/**
 * Free simulation result: the face over a 90-day timeline. A glass card scrubs Day 0 → 90 (the
 * face crossfades and snaps to each day), and a divider compares the selected day with Day 0.
 * The frames are placeholders (the welcome faces) until the simulation pipeline produces real ones.
 */
export default function Simulation() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { setProductPhoto } = useFreeSimulationDraft();

  const progress = useSharedValue(0);
  const [index, setIndex] = useState(0);
  const [panelHeight, setPanelHeight] = useState(PANEL_ESTIMATE);

  // Labels and buttons follow the day nearest the thumb, including mid-drag.
  useAnimatedReaction(
    () => Math.round(progress.get()),
    (nearest, previous) => {
      if (nearest !== previous) scheduleOnRN(setIndex, nearest);
    },
  );

  // Arrival: play the journey once, Day 0 → Day 90, so the change reads before anyone touches it.
  useEffect(() => {
    progress.set(reduceMotion
      ? LAST_FRAME
      : withDelay(700, withTiming(LAST_FRAME, { duration: 2400, easing: Easing.inOut(Easing.cubic) })));
  }, [progress, reduceMotion]);

  const step = (delta: number) => {
    const next = Math.min(LAST_FRAME, Math.max(0, index + delta));
    progress.set(withSpring(next, SNAP_SPRING));
  };

  const scanAnother = () => {
    setProductPhoto(null);
    router.dismissTo("/free-simulation/scan-product");
  };
  const about = () => Alert.alert(t("simulation.about"), t("simulation.aboutBody"), [{ text: t("simulation.ok") }]);

  const layout = faceLayout({
    width: viewport.width,
    height: viewport.height,
    headerBottom: insets.top + 6 + HEADER_HEIGHT,
    panelTop: viewport.height - insets.bottom - 8 - panelHeight,
  });
  const arrowsTop = layout.imageTop + layout.imageWidth * FACE_ASPECT * 0.5 - 20;
  const day = DAYS[index];

  return (
    <View style={{ flex: 1, backgroundColor: colors.studioDeep }}>
      <CompareViewer layout={layout} progress={progress} day={day} />

      <View
        pointerEvents="box-none"
        className="flex-row items-center justify-between"
        style={{ position: "absolute", left: 0, right: 0, top: insets.top + 6, height: HEADER_HEIGHT, paddingHorizontal: SIDE_PADDING + 2 }}
      >
        <GlassIconButton
          icon={{ ios: "chevron.left", android: "arrow_back" }}
          label={t("freeSimulation.back")}
          onPress={goBack}
          directional
        />
        <GlassSurface radius={999} className="h-[40px] flex-row items-center gap-2 px-4">
          <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={16} weight="semibold" tintColor={colors.mark} />
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-sans-medium text-[15px] text-heading">
            {t("simulation.badge")}
          </Text>
        </GlassSurface>
        <MoreMenu onScanAnother={scanAnother} onAbout={about} />
      </View>

      <View
        pointerEvents="box-none"
        className="flex-row justify-between"
        style={{ position: "absolute", left: 0, right: 0, top: arrowsTop, paddingHorizontal: SIDE_PADDING }}
      >
        <GlassIconButton
          icon={{ ios: "chevron.left", android: "chevron_left" }}
          label={t("simulation.previousDay")}
          onPress={() => step(-1)}
          disabled={index === 0}
          directional
        />
        <GlassIconButton
          icon={{ ios: "chevron.right", android: "chevron_right" }}
          label={t("simulation.nextDay")}
          onPress={() => step(1)}
          disabled={index === LAST_FRAME}
          directional
        />
      </View>

      <View
        pointerEvents="box-none"
        style={{ position: "absolute", left: SIDE_PADDING, right: SIDE_PADDING, bottom: insets.bottom + 8 }}
        onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}
      >
        <DaySlider progress={progress} index={index} />

        <View className="mt-3.5">
          <PrimaryButton label={t("simulation.seeSummary")} onPress={() => router.push("/free-simulation/timeline-summary")} />
        </View>
      </View>
    </View>
  );
}

/**
 * Sizes and places the face so the head (hair to chin) sits centered between the header and
 * the timeline panel, as large as fits; the neck runs on behind the panel.
 */
function faceLayout({
  width,
  height,
  headerBottom,
  panelTop,
}: {
  width: number;
  height: number;
  headerBottom: number;
  panelTop: number;
}): FaceLayout {
  const top = headerBottom + 16;
  const bottom = panelTop - 20;
  const span = FACE_CHIN - FACE_TOP;
  const imageHeight = Math.min(width * FACE_SCALE * FACE_ASPECT, (bottom - top) / span);
  const center = (top + bottom) / 2;
  return {
    width,
    height,
    imageWidth: imageHeight / FACE_ASPECT,
    imageTop: center - ((FACE_TOP + FACE_CHIN) / 2) * imageHeight,
    lineTop: headerBottom + 4,
    lineBottom: panelTop - 14,
  };
}
