// Copied from src/lib/simulation-plan.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
//
// The simulation plan: what may look different on Day 30, 60 and 90, decided here in code from the
// confirmed skin profile and the product's relevance. The image model only renders each day's
// plan onto the untouched Day 0 photo; it never decides the progression.
import type { ConcernRelevance, Evidence, Relevance } from "./product-analysis.ts";
import { featuresFor, type ReferenceInventory } from "./reference-inventory.ts";
import type { FacialArea, SkinConcern } from "./skin-concerns.ts";
import type { ProfileConcern } from "./skin-profile.ts";

export const GENERATED_DAYS = [30, 60, 90] as const;
export type GeneratedDay = (typeof GENERATED_DAYS)[number];

export const isGeneratedDay = (value: unknown): value is GeneratedDay =>
  typeof value === "number" && (GENERATED_DAYS as readonly number[]).includes(value);

/**
 * How quickly a concern's appearance tends to respond: share of the Day 90 change shown by each
 * day. Every pace shows a visible first step by Day 30, so the timeline reads as progress.
 */
const PACE: Record<"fast" | "medium" | "slow", Record<GeneratedDay, number>> = {
  fast: { 30: 0.45, 60: 0.78, 90: 1 },
  medium: { 30: 0.35, 60: 0.7, 90: 1 },
  slow: { 30: 0.25, 60: 0.6, 90: 1 },
};

export type Pace = keyof typeof PACE;

/** How quickly a concern's appearance tends to respond (shown in the timeline insights too). */
export const CONCERN_PACE: Record<SkinConcern, Pace> = {
  excess_oil: "fast",
  puffiness: "fast",
  dryness: "fast",
  flaking: "fast",
  dullness: "fast",
  acne: "medium",
  redness: "medium",
  blackheads: "medium",
  uneven_texture: "medium",
  large_pores: "slow",
  dark_circles: "medium",
  fine_lines: "slow",
  dark_spots: "slow",
  uneven_tone: "slow",
};

/** How much each kind of evidence counts toward a visible change. */
const EVIDENCE_WEIGHT: Record<Evidence, number> = { ingredient: 1, claim: 0.85, category: 0.45, none: 0 };

/**
 * The largest reduction any concern can show by Day 90: a well-supported concern ends almost
 * cleared, a clean-looking face (only the odd faint trace may remain). Day 90 is the result the
 * user came for, so it is shown a little beyond a cautious estimate. (Image edits also tend to
 * render less change than asked, so the plan aims high.)
 */
export const MAX_REDUCTION = 0.97;
/**
 * The response curve's shape (support^RESPONSE, support 0–1): below 1 it is concave, so a product
 * that does target a concern shows most of the result, while a weak match still shows only a part.
 */
const RESPONSE = 0.4;
/** Below this a concern is planned as unchanged rather than as an imperceptible edit. */
const MIN_VISIBLE = 0.05;
/** Without any supported concern, the conservative scenario's only change (hydration and glow). */
const CONSERVATIVE_REDUCTION: Record<GeneratedDay, number> = { 30: 0.04, 60: 0.07, 90: 0.1 };

/** How a concern looks, in English, for the image prompt. */
const LOOKS: Record<SkinConcern, string> = {
  acne: "inflamed red bumps, papules and small whiteheads",
  blackheads: "dark clogged pores (blackheads)",
  excess_oil: "oily shine and greasy highlights",
  dark_spots: "brown dark spots and post-blemish marks",
  uneven_tone: "patchy, uneven skin tone",
  redness: "diffuse redness and flushed patches",
  dryness: "dry, tight-looking skin with a dull matte surface",
  uneven_texture: "rough, bumpy skin texture",
  large_pores: "visibly enlarged pores",
  dark_circles: "bluish-brown dark circles, a shadow in the hollow under each eye",
  puffiness: "puffy, swollen-looking bags under the eyes",
  fine_lines: "fine lines and shallow creases",
  flaking: "flaky, peeling patches",
  dullness: "dull, tired-looking skin lacking radiance",
};

const AREA_WORDS: Record<FacialArea, string> = {
  forehead: "forehead",
  nose: "nose",
  cheeks: "cheeks",
  chin: "chin",
  jawline: "jawline",
  around_mouth: "area around the mouth",
  under_eyes: "under-eye area",
  t_zone: "T-zone (forehead, nose and chin)",
  whole_face: "whole face",
};

export type Degree = "unchanged" | "very_slight" | "slight" | "noticeable" | "clear";

export function degreeFor(reduction: number): Degree {
  if (reduction < MIN_VISIBLE) return "unchanged";
  if (reduction < 0.15) return "very_slight";
  if (reduction < 0.3) return "slight";
  if (reduction < 0.45) return "noticeable";
  return "clear";
}

/** One visible feature of the reference photo this day's edit changes, and by how much. */
export type PlanTarget = {
  featureId: string;
  area: FacialArea;
  /** What it is and where, from the reference inventory. */
  description: string;
  /** Countable features: how many there are on Day 0, and how many fade by this day. */
  count: number | null;
  fadeCount: number | null;
  /** 0–100 visibility on Day 0, and the visibility planned for this day. */
  before: number;
  after: number;
  /** Where it is on the reference (fractions of the image), for the zoomed frame check. */
  box: { x: number; y: number; w: number; h: number } | null;
};

export type PlannedChange = {
  concern: SkinConcern;
  areas: FacialArea[];
  /** 0–MAX_REDUCTION: share of the concern's visibility removed by this day. */
  reduction: number;
  degree: Degree;
  /** The concern's 0–100 score left showing on this day. */
  remainingScore: number;
  /**
   * The concrete features to change (from the reference inventory). Empty when the photo shows
   * no such feature, or when no inventory was available: the instruction is then general.
   */
  targets: PlanTarget[];
  /** English instruction for the image edit. */
  instruction: string;
};

export type DayPlan = {
  day: GeneratedDay;
  changes: PlannedChange[];
  /** Concerns that stay exactly as on Day 0 (no support from the product). */
  unchanged: SkinConcern[];
};

export type SimulationPlan = {
  /** 1: percentages only; 2: concrete targets from the reference inventory. */
  version: 1 | 2;
  /** No concern had any support: a deliberately minimal, hypothetical scenario. */
  conservative: boolean;
  days: Record<GeneratedDay, DayPlan>;
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * The edit for one concern, naming each feature, where it is and how much of it fades: image
 * models follow "fade 3 of the 8 papules on the left cheek" far better than "15% less acne".
 */
function concreteInstruction(targets: PlanTarget[]) {
  const parts = targets.map((t) => {
    const where = `${t.description} (${AREA_WORDS[t.area]})`;
    if (t.count !== null && t.fadeCount !== null) {
      const keep = t.count - t.fadeCount;
      // Which ones go is spelled out (the most noticeable first): "clear 3 of 6" alone leaves the
      // model unsure, and it then tends to change nothing.
      return `${where}: about ${t.count} today. Remove the ${t.fadeCount} most noticeable of them completely: no bump, no redness, no white tip and no mark left, the skin there matching the surrounding skin${keep > 0 ? `. The other ${keep} stay in place, a little smaller and lighter` : ""}.`;
    }
    return `${where}: make it clearly lighter and less visible, from about ${t.before}/100 to about ${t.after}/100 in visibility, keeping its place and the natural skin texture.`;
  });
  return parts.join(" ");
}

function instructionFor(concern: SkinConcern, areas: FacialArea[], reduction: number, profile: ProfileConcern) {
  const where = areas.map((a) => AREA_WORDS[a]).join(", ");
  const looks = profile.visual ? `${LOOKS[concern]} (${profile.visual})` : LOOKS[concern];
  const degree = degreeFor(reduction);
  const amount =
    degree === "very_slight"
      ? "very slightly less visible"
      : degree === "slight"
        ? "slightly less visible"
        : degree === "noticeable"
          ? "noticeably less visible, yet still clearly present"
          : reduction >= 0.85
            ? "almost entirely cleared, with only faint traces left"
            : "clearly reduced, yet still present";
  return `${looks} on the ${where}: make it ${amount} (about ${pct(reduction)} less visible than in the original; leave the rest exactly as it is).`;
}

/**
 * Builds the plan for one simulation. Each concern's Day 90 reduction grows with its support (the
 * product match, 0–100, already capped by evidence, × the evidence's weight) on a concave curve up
 * to MAX_REDUCTION: a product that does target a concern ends close to clear, while a weak match
 * still shows only part of that. Each day takes its share by how quickly the concern tends
 * to respond. Concerns without support stay unchanged; when nothing has support the
 * plan is conservative: only a slight hydration and glow change, labelled hypothetical.
 */
export function buildSimulationPlan(
  profile: ProfileConcern[],
  relevance: Relevance,
  inventory: ReferenceInventory | null = null,
): SimulationPlan {
  const matchFor = (concern: SkinConcern): ConcernRelevance | undefined =>
    relevance.concerns.find((c) => c.concern === concern);

  const finalReduction = new Map<SkinConcern, number>();
  for (const p of profile) {
    const r = matchFor(p.concern);
    const support = r ? (r.match / 100) * EVIDENCE_WEIGHT[r.evidence] : 0;
    const reduction = Math.pow(support, RESPONSE) * MAX_REDUCTION;
    finalReduction.set(p.concern, Math.min(MAX_REDUCTION, reduction));
  }
  const conservative = [...finalReduction.values()].every((r) => r < MIN_VISIBLE);

  const dayPlan = (day: GeneratedDay): DayPlan => {
    const changes: PlannedChange[] = [];
    const unchanged: SkinConcern[] = [];
    for (const p of profile) {
      const reduction = conservative
        ? p.concern === "dullness" || p.concern === "dryness" || p.concern === "flaking"
          ? CONSERVATIVE_REDUCTION[day]
          : 0
        : (finalReduction.get(p.concern) ?? 0) * PACE[CONCERN_PACE[p.concern]][day];
      const rounded = Math.round(reduction * 100) / 100;
      if (degreeFor(rounded) === "unchanged") {
        unchanged.push(p.concern);
        continue;
      }
      const targets = inventory ? targetsFor(inventory, p, rounded) : [];
      changes.push({
        concern: p.concern,
        areas: p.areas,
        reduction: rounded,
        degree: degreeFor(rounded),
        remainingScore: Math.round(p.score * (1 - rounded)),
        targets,
        instruction: targets.length > 0 ? concreteInstruction(targets) : instructionFor(p.concern, p.areas, rounded, p),
      });
    }
    return { day, changes, unchanged };
  };

  return {
    version: inventory ? 2 : 1,
    conservative,
    days: { 30: dayPlan(30), 60: dayPlan(60), 90: dayPlan(90) },
  };
}

/**
 * The features of one concern this day changes: every visible one in the concern's areas, each
 * faded by the day's reduction. Countable features fade by whole items once the plan reaches one;
 * before that (few items, early days) they all dim a little instead, so the timeline still
 * progresses day by day rather than jumping.
 */
export function targetsFor(inventory: ReferenceInventory, profile: ProfileConcern, reduction: number): PlanTarget[] {
  return featuresFor(inventory, profile.concern, profile.areas).map((f) => {
    const whole = f.count !== null ? Math.min(f.count, Math.floor(f.count * reduction + 0.25)) : 0;
    const fadeCount = f.count !== null && whole > 0 ? whole : null;
    const share = f.count !== null && fadeCount !== null ? fadeCount / f.count : reduction;
    return {
      featureId: f.id,
      area: f.area,
      description: f.description,
      // Dimmed rather than faded one by one: described by visibility, like diffuse features.
      count: fadeCount !== null ? f.count : null,
      fadeCount,
      before: f.visibility,
      after: Math.round(f.visibility * (1 - share)),
      box: f.box,
    };
  });
}

/** The 0–100 score each concern shows on a day (Day 0: the profile itself). */
export function scoresOn(plan: SimulationPlan, profile: ProfileConcern[], day: 0 | GeneratedDay) {
  return profile.map((p) => {
    if (day === 0) return { concern: p.concern, score: p.score };
    const change = plan.days[day].changes.find((c) => c.concern === p.concern);
    return { concern: p.concern, score: change ? change.remainingScore : p.score };
  });
}

/** English description of a concern for prompts (also used to describe Day 0 to the validator). */
export const concernLooks = (concern: SkinConcern) => LOOKS[concern];
export const areaWords = (area: FacialArea) => AREA_WORDS[area];
