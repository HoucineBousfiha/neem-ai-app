import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";

import { GLASS_LITE } from "@/components/glass/glass-surface";
import { ReportRunCard } from "@/components/report/report-run";
import { PrimaryButton } from "@/components/welcome/primary-button";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import type { AssistantReportCard } from "@/lib/assistant";
import { DEFAULT_PERIOD } from "@/lib/report/select";
import { loadReport, useReportPdf } from "@/lib/report/use-report-pdf";
import { useThemeColors } from "@/theme/colors";

/**
 * A Skincare Report the assistant prepared: which report, then "Create PDF". The PDF is made on the
 * phone from the user's latest records when they tap it (no model call), with the wait shown in the
 * card, then the share sheet opens to save or send it.
 */
export function ReportCard({ report }: { report: AssistantReportCard }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const api = useApi();
  const { run, generate, share, preview } = useReportPdf();
  const days = report.days ?? DEFAULT_PERIOD;
  const title = report.kind === "complete" ? t("skincareReport.complete.title") : t("skincareReport.period.title");
  const line = report.kind === "complete" ? t("skincareReport.complete.body") : t(`skincareReport.periods.d${days}`);

  const create = () =>
    void generate(async () => {
      const content = await loadReport(api, report.kind, days);
      if (!content) alerts.info({ title: t("skincareReport.nothingTitle"), message: t("skincareReport.nothingBody") });
      return content;
    });

  return (
    <View className={`rounded-[22px] p-4 ${GLASS_LITE}`}>
      <View className="flex-row items-center gap-3">
        <View className={`h-10 w-10 items-center justify-center rounded-full ${GLASS_LITE}`}>
          <SymbolView name={{ ios: "doc.richtext", android: "picture_as_pdf" }} size={18} tintColor={colors.mark} />
        </View>
        <View className="flex-1">
          <Text maxFontSizeMultiplier={1.2} className="text-left font-sans-semibold text-[11px] text-foreground-muted">
            {t("skincareReport.title")}
          </Text>
          <Text maxFontSizeMultiplier={1.2} className="mt-0.5 text-left font-display text-[17px] leading-[22px] text-heading">
            {title}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="text-left font-sans text-[13px] leading-[18px] text-foreground-muted">
            {line}
          </Text>
        </View>
      </View>

      {/* The wait and the finished PDF replace the button, in the card itself. */}
      <View className="mt-3.5">
        {run.status === "idle" ? (
          <PrimaryButton compact label={t("skincareReport.cardCreate")} icon={{ ios: "doc.richtext", android: "picture_as_pdf" }} onPress={create} />
        ) : (
          <ReportRunCard bare run={run} onShare={(r) => void share(r)} onPreview={preview} />
        )}
      </View>
    </View>
  );
}
