import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiError, type useApi } from "@/lib/api";

import { deleteReport, type GeneratedReport, generateReportPdf, previewReport, type Progress, shareReport } from "./generate";
import { type PeriodDays, type ReportContent, type ReportKind, selectReport } from "./select";
import type { ReportData } from "./types";
import { alerts } from "@/lib/alerts";

export type ReportRun =
  | { status: "idle" }
  | { status: "generating"; progress: Progress | null }
  | { status: "ready"; report: GeneratedReport };

/** The user's records for the report (Neem Plus: a Free account gets 402 plus_required). */
export async function fetchReportData(api: ReturnType<typeof useApi>) {
  const response = await api("/api/report");
  return (await response.json()) as ReportData;
}

/** Fresh records, laid out as the chosen report; null when there's nothing to put in it. */
export async function loadReport(api: ReturnType<typeof useApi>, kind: ReportKind, days: PeriodDays) {
  const content = selectReport(await fetchReportData(api), kind, days, new Date());
  return content.hasContent ? content : null;
}

/**
 * Making a Skincare Report PDF, shared by the report sheet and the assistant's report card: one run
 * at a time (repeated taps do nothing), progress for the wait shown in place, then the share sheet.
 * The PDF is deleted when it's replaced or the screen showing it goes away.
 */
export function useReportPdf() {
  const { t } = useTranslation();
  const [run, setRun] = useState<ReportRun>({ status: "idle" });
  const busy = useRef(false);
  const current = useRef<GeneratedReport | null>(null);

  useEffect(
    () => () => {
      if (current.current) deleteReport(current.current);
    },
    [],
  );

  const share = useCallback(
    async (report: GeneratedReport) => {
      const shared = await shareReport(report.uri, t("skincareReport.title")).catch((err) => {
        console.warn("Sharing the report failed:", err);
        return true;
      });
      if (!shared) alerts.warning(t("skincareReport.shareUnavailable"));
    },
    [t],
  );

  /** Drops the finished PDF (another choice makes it stale). */
  const discard = useCallback(() => {
    if (busy.current) return;
    if (current.current) deleteReport(current.current);
    current.current = null;
    setRun({ status: "idle" });
  }, []);

  /** Makes the PDF from `getContent` (null: nothing to report, the caller has said so), then shares it. */
  const generate = useCallback(
    async (getContent: () => Promise<ReportContent | null>) => {
      if (busy.current) return;
      busy.current = true;
      setRun({ status: "generating", progress: null });
      try {
        const content = await getContent();
        if (!content) {
          setRun({ status: "idle" });
          return;
        }
        if (current.current) deleteReport(current.current);
        const report = await generateReportPdf(content, (progress) => setRun({ status: "generating", progress }));
        current.current = report;
        setRun({ status: "ready", report });
        await share(report);
      } catch (err) {
        setRun(current.current ? { status: "ready", report: current.current } : { status: "idle" });
        // Neem Plus ended since the screen opened: the plans, not an error.
        if (err instanceof ApiError && err.status === 402) {
          router.push("/paywall");
          return;
        }
        // With the stack: the failing step is otherwise hard to tell from the message alone.
        console.warn("Generating the report failed:", err, err instanceof Error ? err.stack : "");
        alerts.error(t("skincareReport.failed"));
      } finally {
        busy.current = false;
      }
    },
    [share, t],
  );

  const preview = useCallback((report: GeneratedReport) => void previewReport(report.uri), []);

  return { run, generate, share, preview, discard };
}
