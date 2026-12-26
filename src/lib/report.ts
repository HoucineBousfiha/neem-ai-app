import { router } from "expo-router";
import { useSyncExternalStore } from "react";

import type { useApi } from "@/lib/api";
import { readPreferences, writePreferences } from "@/lib/preferences";
import type { Report, ReportKind } from "@/shared/marketplace";

// Reporting from the app (PLAN.md 7.11). Whatever people see from others or from AI opens Report a
// problem about that thing; the report goes to Sentry and to the admin dashboard.

export type ReportTarget = {
  kind: Exclude<ReportKind, "general">;
  /** The slug of a product or shop; the id of a review, chat message, simulation, skin profile, product scan or assistant message. */
  subject: string;
  /** The simulation day on screen (0, 30, 60, 90). */
  day?: number;
  /** A short name to show what the report is about. */
  label?: string | null;
  /** The reported text itself (a review, an assistant reply). */
  content?: string | null;
};

// Route params travel in the URL: long text is cut.
const MAX_CONTENT = 1500;

export function openReport({ kind, subject, day, label, content }: ReportTarget) {
  router.push({
    pathname: "/report-problem",
    params: {
      kind,
      subject,
      ...(day !== undefined && { day: String(day) }),
      ...(label && { label }),
      ...(content && { content: content.slice(0, MAX_CONTENT) }),
    },
  });
}

/** Files the report with Neem. Tried twice; if both fail, it has still reached the team through Sentry. */
export async function sendReport(api: ReturnType<typeof useApi>, report: Report) {
  const send = () => api("/api/reports", { method: "POST", json: report });
  await send()
    .catch(send)
    .catch((err) => console.warn("The report was not recorded:", err));
}

// ─── Reported reviews fold away for the person who reported them ───────────────────────────────

const KEPT = 200;
let reported: readonly string[] | undefined;
const listeners = new Set<() => void>();
const current = () => (reported ??= readPreferences().reportedReviews ?? []);

export function noteReportedReview(id: string) {
  if (current().includes(id)) return;
  reported = [id, ...current()].slice(0, KEPT);
  try {
    writePreferences({ reportedReviews: [...reported] });
  } catch {
    // Kept for this run only.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useReportedReview = (id: string) => useSyncExternalStore(subscribe, () => current().includes(id), () => false);
