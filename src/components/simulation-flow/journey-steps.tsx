import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useThemeColors } from "@/theme/colors";

export type JourneyState = "done" | "active" | "waiting" | "failed";
export type JourneyKey = "skin" | "product" | "simulation" | "results";

const NODE = 28;

const ICONS: Record<JourneyKey, SymbolViewProps["name"]> = {
  skin: { ios: "face.smiling", android: "face" },
  product: { ios: "drop", android: "water_drop" },
  simulation: { ios: "sparkles", android: "auto_awesome" },
  results: { ios: "clock", android: "schedule" },
};

/**
 * The simulation's steps as a timeline (design/ai-simulation-screen, concept 2): skin analysis,
 * product analysis, simulation in progress, results. Done steps are forest discs with a check and
 * fill the line up to them; the step under way glows and breathes; the next ones are quiet rings.
 * Only what the server reported: `steps` comes from the run's real status. `detail` is a short line
 * under the step under way (e.g. "1 of 3 days ready").
 */
export function JourneySteps({ steps, detail }: { steps: { key: JourneyKey; state: JourneyState }[]; detail?: string | null }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  // The line fills to the furthest step that is done or under way.
  const reached = steps.reduce((last, s, i) => (s.state === "done" || s.state === "active" ? i : last), 0);
  const span = 100 - 100 / steps.length; // from the first node's center to the last one's

  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t("preparing.journey.label")}>
      <View>
        {/* The track and its filled part, centered on the nodes. */}
        <View
          className="absolute rounded-full"
          style={{ top: NODE / 2 - 1, height: 2, start: `${50 / steps.length}%`, end: `${50 / steps.length}%`, backgroundColor: colors.neonTrack }}
        />
        <View
          className="absolute rounded-full"
          style={{ top: NODE / 2 - 1, height: 2, start: `${50 / steps.length}%`, width: `${(span * reached) / (steps.length - 1)}%`, backgroundColor: colors.mark }}
        />
        <View className="flex-row">
          {steps.map((step) => (
            <View
              key={step.key}
              className="flex-1 items-center px-0.5"
              accessible
              accessibilityLabel={`${t(`preparing.journey.${step.key}`)}, ${t(`preparing.state.${step.state}`)}`}
            >
              <Node state={step.state} icon={ICONS[step.key]} />
              <Text
                maxFontSizeMultiplier={1.2}
                numberOfLines={2}
                className={`mt-2 text-center text-[12px] leading-[15px] ${
                  step.state === "active" ? "font-sans-semibold text-heading" : step.state === "done" ? "font-sans-medium text-heading" : "font-sans text-foreground-muted"
                }`}
              >
                {t(`preparing.journey.${step.key}`)}
              </Text>
              {step.state === "active" && detail ? (
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="mt-0.5 text-center font-sans text-[11px] text-mark">
                  {detail}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function Node({ state, icon }: { state: JourneyState; icon: SymbolViewProps["name"] }) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const breath = useSharedValue(0);
  useEffect(() => {
    if (state !== "active" || reduceMotion) return;
    breath.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [breath, state, reduceMotion]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.35 + breath.value * 0.65, transform: [{ scale: 1 + breath.value * 0.12 }] }));

  if (state === "done") {
    return (
      <View
        className="items-center justify-center rounded-full"
        style={{
          width: NODE,
          height: NODE,
          experimental_backgroundImage: `linear-gradient(180deg, ${colors.ctaForest} 0%, ${colors.ctaForestDeep} 100%)`,
          boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: colors.sheen, inset: true }],
        }}
      >
        <SymbolView name={{ ios: "checkmark", android: "check" }} size={13} weight="bold" tintColor={colors.onBrand} />
      </View>
    );
  }

  if (state === "active") {
    return (
      <View className="items-center justify-center" style={{ width: NODE, height: NODE }}>
        <Animated.View
          className="absolute rounded-full"
          style={[{ width: NODE, height: NODE, borderWidth: 2, borderColor: colors.neon, boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 10, color: colors.neonGlow }] }, halo]}
        />
        <View className="h-[14px] w-[14px] rounded-full" style={{ backgroundColor: colors.mark, boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 6, color: colors.neonGlow }] }} />
      </View>
    );
  }

  return (
    <View
      className="items-center justify-center rounded-full bg-canvas"
      style={{ width: NODE, height: NODE, borderWidth: 1.5, borderColor: state === "failed" ? colors.warning : colors.foregroundSubtle }}
    >
      <SymbolView
        name={state === "failed" ? { ios: "exclamationmark", android: "priority_high" } : icon}
        size={12}
        weight="semibold"
        tintColor={state === "failed" ? colors.warning : colors.foregroundSubtle}
      />
    </View>
  );
}
