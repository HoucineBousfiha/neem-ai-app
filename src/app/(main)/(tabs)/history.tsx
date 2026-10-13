import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { I18nManager, Text, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";

import { GLASS_LITE, GlassSurface } from "@/components/glass/glass-surface";
import { FaceThumb } from "@/components/simulation/face-thumb";
import { TabScreen } from "@/components/tabs/tab-screen";
import { useAccount } from "@/lib/account";
import { LAST_FRAME } from "@/lib/simulation-timeline";
import { useThemeColors } from "@/theme/colors";

const THUMB = 104;

/** History tab: the simulation saved in this session, or an empty state. */
export default function History() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const { savedSimulationAt } = useAccount();

  return (
    <TabScreen title={t("history.title")} subtitle={t("history.subtitle")}>
      <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(150).duration(450)} className="mt-8">
        {savedSimulationAt !== null ? <LatestSimulation /> : <EmptyState />}
      </Animated.View>
    </TabScreen>
  );
}

/** The saved simulation: Day 0 → Day 90 side by side. */
function LatestSimulation() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <GlassSurface radius={26} className="px-5 pb-5 pt-[18px]">
      <Text maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[14px] text-foreground-muted">
        {t("history.latestTitle")}
      </Text>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t("history.latestLabel")}
        className="mt-4 flex-row items-center justify-center gap-4"
      >
        <DayFace frame={0} label={t("simulation.day", { day: 0 })} />
        <View className={`h-9 w-9 items-center justify-center rounded-full ${GLASS_LITE}`}>
          <SymbolView
            name={{ ios: "arrow.right", android: "arrow_forward" }}
            size={15}
            weight="semibold"
            tintColor={colors.mark}
            style={{ transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
          />
        </View>
        <DayFace frame={LAST_FRAME} label={t("simulation.day", { day: 90 })} />
      </View>

      <View className="mt-5 flex-row items-center justify-between">
        <Text maxFontSizeMultiplier={1.2} className="text-left font-display text-[20px] leading-[26px] text-heading">
          {t("history.latestName")}
        </Text>
        <View className="flex-row items-center gap-1.5">
          <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={15} tintColor={colors.mark} />
          <Text maxFontSizeMultiplier={1.3} className="font-sans-medium text-[13px] text-mark">
            {t("history.savedJustNow")}
          </Text>
        </View>
      </View>
    </GlassSurface>
  );
}

function DayFace({ frame, label }: { frame: number; label: string }) {
  return (
    <View className="items-center">
      <FaceThumb frame={frame} size={THUMB} radius={22} />
      <Text maxFontSizeMultiplier={1.3} className="mt-2 font-sans-medium text-[14px] text-heading">
        {label}
      </Text>
    </View>
  );
}

function EmptyState() {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <GlassSurface radius={26} className="items-center px-6 py-8">
      <SymbolView name={{ ios: "sparkles", android: "auto_awesome" }} size={28} tintColor={colors.mark} />
      <Text maxFontSizeMultiplier={1.2} className="mt-3 text-center font-display text-[22px] leading-[28px] text-heading">
        {t("history.emptyTitle")}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="mt-1.5 text-center font-sans text-[15px] leading-[22px] text-foreground-muted">
        {t("history.emptyBody")}
      </Text>
    </GlassSurface>
  );
}
