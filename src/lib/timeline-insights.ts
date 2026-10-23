// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
//
// Detailed timeline insights (Neem Plus): for each concern of the simulation's skin profile, what the
// timeline shows and why, read from what the simulation already holds: its plan (how much of each
// concern fades by Day 30, 60 and 90), the relevance its plan used (the match, the label evidence and
// the short note), and how quickly that kind of concern tends to respond. No model call.
import type { ConcernRelevance, Evidence, Relevance } from "./product-analysis.ts";
import { CONCERN_PACE, GENERATED_DAYS, type GeneratedDay, type Pace, type SimulationPlan } from "./simulation-plan.ts";
import type { FacialArea, SkinConcern } from "./skin-concerns.ts";
import type { ProfileConcern, Severity } from "./skin-profile.ts";

export type ConcernInsight = {
  concern: SkinConcern;
  severity: Severity;
  areas: FacialArea[];
  /** 0–100, how well the product lines up with this concern, and what that rests on. */
  match: number;
  evidence: Evidence;
  /** Ingredients or claims from the label the match rests on. */
  basis: string[];
  /** One short sentence in the simulation's language (may be empty). */
  note: string;
  pace: Pace;
  /** Share of the concern's visibility gone by each day, 0–1 (0: it stays as on Day 0). */
  reduction: Record<GeneratedDay, number>;
};

export type TimelineInsights = {
  /** 0–10 overall match, and how many concerns the product targets. */
  score: number;
  targeted: number;
  /** Why, in two or three sentences (simulation's language; may be empty). */
  summary: string;
  /** No concern had support: the timeline is a deliberately minimal scenario. */
  conservative: boolean;
  /** Most visible change first. */
  concerns: ConcernInsight[];
};

const SEVERITY_RANK: Record<Severity, number> = { high: 0, moderate: 1, mild: 2 };
const NO_MATCH: Omit<ConcernRelevance, "concern"> = { match: 0, evidence: "none", basis: [], note: "" };

export function buildTimelineInsights(profile: ProfileConcern[], relevance: Relevance | null, plan: SimulationPlan): TimelineInsights {
  const concerns = profile.map((p): ConcernInsight => {
    const match = relevance?.concerns.find((c) => c.concern === p.concern) ?? { concern: p.concern, ...NO_MATCH };
    const reduction = Object.fromEntries(
      GENERATED_DAYS.map((day) => [day, plan.days[day]?.changes.find((c) => c.concern === p.concern)?.reduction ?? 0]),
    ) as Record<GeneratedDay, number>;
    return {
      concern: p.concern,
      severity: p.severity,
      areas: p.areas,
      match: match.match,
      evidence: match.evidence,
      basis: match.basis,
      note: match.note,
      pace: CONCERN_PACE[p.concern],
      reduction,
    };
  });
  concerns.sort((a, b) => b.reduction[90] - a.reduction[90] || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return {
    score: relevance?.score ?? 0,
    targeted: relevance?.targeted ?? 0,
    summary: relevance?.summary ?? "",
    conservative: plan.conservative,
    concerns,
  };
}

/** A reduction as the whole percentage shown on screen (never "0%" for a change that is planned). */
export const reductionPercent = (reduction: number) => (reduction <= 0 ? 0 : Math.max(1, Math.round(reduction * 100)));
