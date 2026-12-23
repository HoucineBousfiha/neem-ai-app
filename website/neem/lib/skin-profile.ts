// Copied from src/lib/skin-profile.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
import {
  DEFAULT_AREAS,
  type FacialArea,
  isFacialArea,
  isSkinConcern,
  PROFILE_CONCERNS,
  type SkinConcern,
} from "./skin-concerns.ts";

export const SEVERITIES = ["mild", "moderate", "high"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const isSeverity = (value: unknown): value is Severity =>
  typeof value === "string" && (SEVERITIES as readonly string[]).includes(value);

export type ProfileConcern = {
  concern: SkinConcern;
  severity: Severity;
  /** 0–100: how strongly the concern shows, drawn as the bar's fill. */
  score: number;
  /** Facial regions where it shows. */
  areas: FacialArea[];
  /** Short visual note in English for the simulation plan (e.g. "small red bumps"); never shown. */
  visual: string | null;
};

/** At most this many concerns per profile: more makes the simulation edits unfocused. */
export const MAX_CONCERNS = 6;
const MAX_VISUAL_LENGTH = 160;

/** The score a severity is drawn with when the user changes it (and for chips without a description). */
export const SEVERITY_SCORE: Record<Severity, number> = { mild: 30, moderate: 55, high: 80 };

/** Severity a score falls in, so a parsed score and its label never disagree. */
export function severityForScore(score: number): Severity {
  return score >= 70 ? "high" : score >= 45 ? "moderate" : "mild";
}

const clampScore = (n: number) => Math.round(Math.min(100, Math.max(5, n)));

/**
 * Validates concerns from the language model or the app: known concerns only, one entry each,
 * known areas, scores kept consistent with their severity. Returns null when nothing valid is left.
 */
export function parseProfileConcerns(input: unknown): ProfileConcern[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<SkinConcern>();
  const result: ProfileConcern[] = [];
  for (const raw of input) {
    if (typeof raw !== "object" || raw === null) continue;
    const item = raw as Record<string, unknown>;
    if (!isSkinConcern(item.concern) || seen.has(item.concern)) continue;
    const severity = isSeverity(item.severity) ? item.severity : null;
    const rawScore = typeof item.score === "number" && Number.isFinite(item.score) ? item.score : null;
    if (!severity && rawScore === null) continue;
    let score = rawScore === null ? SEVERITY_SCORE[severity!] : clampScore(rawScore);
    // The label wins: pull the score into the severity's band when they disagree.
    const finalSeverity = severity ?? severityForScore(score);
    if (severityForScore(score) !== finalSeverity) score = SEVERITY_SCORE[finalSeverity];
    const areas = Array.isArray(item.areas) ? [...new Set(item.areas.filter(isFacialArea))] : [];
    const visual =
      typeof item.visual === "string" && item.visual.trim() ? item.visual.trim().slice(0, MAX_VISUAL_LENGTH) : null;
    seen.add(item.concern);
    result.push({
      concern: item.concern,
      severity: finalSeverity,
      score,
      areas: areas.length > 0 ? areas : DEFAULT_AREAS[item.concern],
      visual,
    });
    if (result.length === MAX_CONCERNS) break;
  }
  return result.length > 0 ? result : null;
}

/**
 * Profile for chips picked without a description: nothing to read severity from, so each concern
 * starts at moderate in its usual areas. The user adjusts it on the profile screen.
 */
export function chipsProfile(concerns: readonly SkinConcern[]): ProfileConcern[] {
  return [...new Set(concerns)]
    .filter(isSkinConcern)
    .slice(0, MAX_CONCERNS)
    .map((concern) => ({
      concern,
      severity: "moderate",
      score: SEVERITY_SCORE.moderate,
      areas: DEFAULT_AREAS[concern],
      visual: null,
    }));
}

/** An edit from the profile screen: change one concern's severity, or remove it. */
export type ProfileEdit = { concern: SkinConcern; severity: Severity } | { concern: SkinConcern; remove: true };

export function parseProfileEdit(input: unknown): ProfileEdit | null {
  if (typeof input !== "object" || input === null) return null;
  const body = input as Record<string, unknown>;
  if (!isSkinConcern(body.concern)) return null;
  if (body.remove === true) return { concern: body.concern, remove: true };
  if (isSeverity(body.severity)) return { concern: body.concern, severity: body.severity };
  return null;
}

/** Applies an edit. Removing the last concern is refused (null): a profile needs at least one. */
export function applyProfileEdit(concerns: ProfileConcern[], edit: ProfileEdit): ProfileConcern[] | null {
  if (!concerns.some((c) => c.concern === edit.concern)) return null;
  if ("remove" in edit) {
    const rest = concerns.filter((c) => c.concern !== edit.concern);
    return rest.length > 0 ? rest : null;
  }
  return concerns.map((c) =>
    c.concern === edit.concern ? { ...c, severity: edit.severity, score: SEVERITY_SCORE[edit.severity] } : c,
  );
}

/** The concern list the language model may answer with (its JSON schema enum). */
export const CONCERN_ENUM = [...PROFILE_CONCERNS];
