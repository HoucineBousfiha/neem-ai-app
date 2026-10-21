import { router } from "expo-router";

/**
 * AI-generated content a user can report from where they see it (App Store and Google Play ask for
 * this on generative AI output). Each opens Report a problem about that content; the report reaches
 * the team as Sentry user feedback, tagged with what was reported and its id.
 */
export const AI_REPORT_SUBJECTS = ["simulation", "summary", "profile", "product", "relevance", "assistant"] as const;
export type AiReportSubject = (typeof AI_REPORT_SUBJECTS)[number];

export const isAiReportSubject = (value: unknown): value is AiReportSubject => AI_REPORT_SUBJECTS.some((s) => s === value);

export type AiReportTarget = {
  about: AiReportSubject;
  /** The simulation, skin profile, product scan or assistant message reported. */
  id: string;
  /** A simulation day on screen (0, 30, 60, 90). */
  day?: number;
  /** A short name to show what the report is about (the product). */
  label?: string | null;
  /** The reported text itself, when it isn't stored where the team can look it up (an assistant reply). */
  content?: string | null;
};

// Route params travel in the URL: long text is cut.
const MAX_CONTENT = 1500;

export function openAiReport(target: AiReportTarget) {
  router.push({
    pathname: "/report-problem",
    params: {
      about: target.about,
      id: target.id,
      ...(target.day !== undefined && { day: String(target.day) }),
      ...(target.label && { product: target.label }),
      ...(target.content && { content: target.content.slice(0, MAX_CONTENT) }),
    },
  });
}
