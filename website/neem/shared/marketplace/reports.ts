// Copied from src/shared/marketplace/reports.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Reporting (PLAN.md 7.11): what can be reported, what can be wrong with it, and reading a report
// sent by the app or the website. The App Store and Google Play ask for a way to report content made
// by users or by AI, always with "offensive" among the reasons. Pure.

/** `analysis` is the AI's reading of a scanned product, `product` a marketplace page; `general` is about Neem itself. */
export const REPORT_ISSUES = {
  product: ["counterfeit", "unsafe", "misleading", "details", "offensive", "other"],
  shop: ["scam", "counterfeit", "behavior", "offensive", "other"],
  review: ["offensive", "spam", "personal", "untrue", "other"],
  message: ["offensive", "scam", "spam", "personal", "other"],
  /** A whole conversation, about the person or shop on the other side. */
  chat: ["offensive", "scam", "spam", "personal", "other"],
  simulation: ["face", "change", "quality", "offensive", "other"],
  summary: ["inaccurate", "offensive", "harmful", "other"],
  profile: ["inaccurate", "face", "offensive", "other"],
  analysis: ["product", "inaccurate", "offensive", "other"],
  relevance: ["inaccurate", "harmful", "offensive", "other"],
  assistant: ["inaccurate", "harmful", "offensive", "other"],
  general: ["account", "orders", "scan", "simulation", "routine", "billing", "other"],
} as const;
export type ReportKind = keyof typeof REPORT_ISSUES;
export type ReportIssue = (typeof REPORT_ISSUES)[ReportKind][number];
export const REPORT_KINDS = Object.keys(REPORT_ISSUES) as ReportKind[];
export const isReportKind = (value: unknown): value is ReportKind => typeof value === "string" && Object.hasOwn(REPORT_ISSUES, value);

/** What the marketplace shows, anyone can report. The rest belongs to an account (a message or a chat, to the two who write). */
export const PUBLIC_REPORT_KINDS = ["product", "shop", "review", "general"] as const satisfies readonly ReportKind[];
export const isPublicReport = (kind: ReportKind) => (PUBLIC_REPORT_KINDS as readonly ReportKind[]).includes(kind);
/** Made by AI: the area it has in Sentry. */
export const isAiReport = (kind: ReportKind) => !isPublicReport(kind) && kind !== "message" && kind !== "chat";

export const REPORT_NOTE_MAX = 2000;
/** A general problem needs words; for the rest a reason is enough. */
export const REPORT_NOTE_MIN = 10;
export const reportReady = (kind: ReportKind, issue: ReportIssue | null, note: string) => issue !== null && (kind !== "general" || note.trim().length >= REPORT_NOTE_MIN);

export type Report = {
  /** Made by the sender: sent twice, it is one report. Also its tag in Sentry (`report.id`). */
  id: string;
  kind: ReportKind;
  /** The slug of a product or shop, the id of the rest, null for `general`. */
  subject: string | null;
  issue: ReportIssue;
  note: string | null;
  /** The simulation day on screen. */
  day: number | null;
  locale: "en" | "fr" | "ar";
  platform: "ios" | "android" | "web";
  appVersion: string | null;
  /** The app already sent it to Sentry, with what only the phone has (device, screenshot). */
  inSentry: boolean;
};

/** How a report is found in Sentry, whichever side sent it there. */
export const reportTags = (report: Pick<Report, "id" | "kind" | "issue" | "platform" | "subject" | "day">): Record<string, string> => ({
  area: report.kind === "general" ? "feedback" : isAiReport(report.kind) ? "ai_content" : "marketplace_content",
  "report.id": report.id,
  "report.kind": report.kind,
  "report.issue": report.issue,
  "report.platform": report.platform,
  ...(report.subject && { "report.subject": report.subject }),
  ...(report.day !== null && { "report.day": String(report.day) }),
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** A report from a request body, or null when it isn't one. */
export function parseReport(body: Record<string, unknown> | null): Report | null {
  if (!body || !isReportKind(body.kind) || typeof body.id !== "string" || !UUID.test(body.id)) return null;
  const { kind } = body;
  const shape = kind === "product" || kind === "shop" ? SLUG : UUID;
  if (kind !== "general" && !(typeof body.subject === "string" && shape.test(body.subject))) return null;
  const issue = REPORT_ISSUES[kind].find((one) => one === body.issue);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, REPORT_NOTE_MAX) : "";
  if (!issue || !reportReady(kind, issue, note)) return null;
  return {
    id: body.id.toLowerCase(),
    kind,
    subject: kind === "general" ? null : (body.subject as string),
    issue,
    note: note || null,
    day: [0, 30, 60, 90].find((day) => day === body.day) ?? null,
    locale: body.locale === "fr" || body.locale === "ar" ? body.locale : "en",
    platform: body.platform === "ios" || body.platform === "android" ? body.platform : "web",
    appVersion: typeof body.appVersion === "string" ? body.appVersion.slice(0, 40) : null,
    inSentry: body.inSentry === true,
  };
}

// ─── What an admin decides ──────────────────────────────────────────────────────────────────────

/**
 * dismiss: nothing is wrong. handle: something was done about it elsewhere. remove: hides the review,
 * the message or the product, suspends the shop. For a scan other people get too: keep (it is right, share it
 * again), stop (never share it), fixed (the marketplace product was corrected).
 */
export type ReportDecision = "dismiss" | "handle" | "remove" | "keep" | "stop" | "fixed";
const DECISIONS: readonly ReportDecision[] = ["dismiss", "handle", "remove", "keep", "stop", "fixed"];
export const isReportDecision = (value: unknown): value is ReportDecision => DECISIONS.includes(value as ReportDecision);
export const REMOVABLE: readonly ReportKind[] = ["product", "shop", "review", "message"];

/** The decisions offered for a report. `scan`: what the reported analysis is shared as, when it is. */
export const decisionsFor = (kind: ReportKind, scan: "scan" | "listing" | null = null): ReportDecision[] =>
  scan === "scan" ? ["keep", "stop"] : scan === "listing" ? ["fixed", "keep"] : REMOVABLE.includes(kind) ? ["dismiss", "handle", "remove"] : ["dismiss", "handle"];
/** Whether the reports were right. */
export const upheld = (decision: ReportDecision) => decision !== "dismiss" && decision !== "keep";
