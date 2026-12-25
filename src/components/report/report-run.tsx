import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { PulseDots } from "@/components/skeleton/skeleton";
import type { GeneratedReport } from "@/lib/report/generate";
import type { ReportRun } from "@/lib/report/use-report-pdf";
import { useThemeColors } from "@/theme/colors";
import { useMotion } from "@/theme/motion";

/**
 * A Skincare Report being made, in place (the steps with their state), then the finished PDF with
 * Share and Preview. Shared by the report sheet and the assistant's report card. `bare` drops the
 * card's own surface, for a parent that already draws one.
 */
export function ReportRunCard({
  run,
  onShare,
  onPreview,
  bare = false,
}: {
  run: Exclude<ReportRun, { status: "idle" }>;
  onShare: (report: GeneratedReport) => void;
  onPreview: (report: GeneratedReport) => void;
  bare?: boolean;
}) {
  const { t } = useTranslation();
  const motion = useMotion();
  const colors = useThemeColors();
  const surface = bare ? "" : `rounded-[22px] px-4 py-4 ${GLASS_LITE}`;

  if (run.status === "ready") {
    return (
      <Animated.View entering={motion.rise(0, 12)} className={surface}>
        <View className="flex-row items-center gap-3">
          <SymbolView name={{ ios: "checkmark.seal.fill", android: "verified" }} size={22} tintColor={colors.mark} />
          <View className="flex-1">
            <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
              {t("skincareReport.readyTitle")}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] text-foreground-muted">
              {t("skincareReport.readyPages", { count: run.report.pages })}
            </Text>
          </View>
        </View>
        <View className="mt-4 flex-row gap-2.5">
          <SecondaryAction icon={{ ios: "square.and.arrow.up", android: "share" }} label={t("skincareReport.share")} onPress={() => onShare(run.report)} />
          <SecondaryAction icon={{ ios: "eye", android: "visibility" }} label={t("skincareReport.preview")} onPress={() => onPreview(run.report)} />
        </View>
      </Animated.View>
    );
  }

  // Before the first progress, the records are still being read.
  const progress = run.progress;
  const current = progress?.step ?? "records";
  const steps = [
    { key: "records", done: progress !== null, detail: null },
    {
      key: "photos",
      done: current === "layout",
      detail: progress?.step === "photos" && progress.total > 0 ? t("skincareReport.photosProgress", { done: progress.done, total: progress.total }) : null,
    },
    { key: "layout", done: false, detail: null },
  ] as const;

  return (
    <Animated.View entering={motion.rise(0, 12)} className={surface} accessibilityLiveRegion="polite">
      <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[17px] leading-[22px] text-heading">
        {t("skincareReport.preparingTitle")}
      </Text>
      <View className="mt-3 gap-2.5">
        {steps.map((step) => {
          const active = !step.done && step.key === current;
          return (
            <View key={step.key} className="flex-row items-center gap-3">
              <View className="h-5 w-5 items-center justify-center">
                {step.done ? (
                  <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle" }} size={18} tintColor={colors.mark} />
                ) : active ? (
                  <PulseDots size={4} />
                ) : (
                  <View className="h-3.5 w-3.5 rounded-full" style={{ borderWidth: 1.5, borderColor: colors.foregroundSubtle }} />
                )}
              </View>
              <Text
                maxFontSizeMultiplier={1.3}
                className={`flex-1 text-left font-sans text-[14px] ${step.done || active ? "text-heading" : "text-foreground-muted"}`}
              >
                {t(`skincareReport.steps.${step.key}`)}
              </Text>
              {step.detail && (
                <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] text-foreground-muted">
                  {step.detail}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

/** Glass capsule for the finished report's actions (the forest button stays "Generate"). */
function SecondaryAction({ icon, label, onPress }: { icon: SymbolViewProps["name"]; label: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="flex-1">
      {({ pressed }) => (
        <View className={`h-11 flex-row items-center justify-center gap-2 rounded-full px-3 ${GLASS_LITE}`} style={{ opacity: pressed ? 0.8 : 1 }}>
          <SymbolView name={icon} size={16} tintColor={colors.mark} />
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} className="text-left font-sans-medium text-[15px] text-heading">
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
