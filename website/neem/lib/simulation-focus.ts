// Copied from src/lib/simulation-focus.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
//
// What a product's simulation is about (PLAN.md 7.15): the one to four concerns the product is for,
// and where on the face. Worked out in code from what is known of the product, so the person is
// asked only about those concerns, the AI changes only that part of the face, and nobody waits for
// (or pays for) a model to guess what an eye cream is for.
import type { ProductExtraction, Relevance } from "./product-analysis.ts";
import type { ReferenceInventory } from "./reference-inventory.ts";
import type { SimulationPlan } from "./simulation-plan.ts";
import { DEFAULT_AREAS, type FacialArea, isSkinConcern, PROFILE_CONCERNS, type SkinConcern } from "./skin-concerns.ts";
import { isSeverity, type ProfileConcern, SEVERITY_SCORE, type Severity } from "./skin-profile.ts";

/** The shop's categories, as the simulation names a kind of product. */
export const CATEGORY_OF: Record<string, NonNullable<ProductExtraction["category"]>> = {
  cleansers: "cleanser",
  toners: "toner",
  serums: "serum",
  moisturisers: "moisturizer",
  sunscreen: "sunscreen",
  exfoliants: "exfoliant",
  masks: "mask",
  "eye-care": "eye_cream",
  treatments: "spot_treatment",
};

/** `skin_profiles.source` of the answers about one product: never the person's own skin description. */
export const FOCUS_SOURCE = "focus";

/** More questions than this would be a form; more concerns, an edit about nothing in particular. */
export const MAX_FOCUS = 4;

/**
 * How it is known: stated (the product's reviewed concerns, or its label), ingredient (one it is
 * known by, in the list or the name), category (only this kind of product suggests it).
 */
export type FocusBasis = "stated" | "ingredient" | "category";
export type FocusConcern = { concern: SkinConcern; areas: FacialArea[]; basis: FocusBasis; ingredient: string | null };
export type SimulationFocus = {
  concerns: FocusConcern[];
  /** eyes: only the skin around the eyes changes. */
  zone: "eyes" | "face";
};

type Facts = Pick<ProductExtraction, "category" | "ingredients" | "name"> & { concerns?: readonly string[] };

/** What skin around the eyes can show; an eye product is never about acne or oily skin. */
const EYE_CONCERNS: readonly SkinConcern[] = ["dark_circles", "puffiness", "fine_lines", "dryness"];

/**
 * Ingredients commonly used in cosmetics for a concern, by how an INCI list or a product's name
 * writes them. Only well-known ones: an ingredient that isn't here says nothing.
 */
const KNOWN_FOR: { words: RegExp; label: string; concerns: SkinConcern[] }[] = [
  { words: /\bcaffeine\b|caféine/i, label: "Caffeine", concerns: ["puffiness", "dark_circles"] },
  { words: /\bsalicylic acid\b|acide salicylique|\bbha\b/i, label: "Salicylic Acid", concerns: ["blackheads", "acne"] },
  { words: /\bbenzoyl peroxide\b/i, label: "Benzoyl Peroxide", concerns: ["acne"] },
  { words: /\bazelaic acid\b|acide azélaïque/i, label: "Azelaic Acid", concerns: ["redness", "acne"] },
  { words: /\bniacinamide\b/i, label: "Niacinamide", concerns: ["excess_oil", "large_pores", "uneven_tone"] },
  { words: /\bascorbic\b|\bascorbyl\b|\bvitamin c\b|vitamine c/i, label: "Vitamin C", concerns: ["dullness", "dark_spots"] },
  { words: /\balpha[- ]arbutin\b|\btranexamic acid\b/i, label: "Alpha-Arbutin", concerns: ["dark_spots", "uneven_tone"] },
  { words: /\bretinol\b|\bretinal\b|\bretinaldehyde\b|rétinol|\bhydroxypinacolone retinoate\b|\bbakuchiol\b/i, label: "Retinol", concerns: ["fine_lines", "uneven_texture"] },
  { words: /\bglycolic acid\b|acide glycolique|\blactic acid\b|acide lactique|\bmandelic acid\b/i, label: "Glycolic Acid", concerns: ["uneven_texture", "dullness"] },
  { words: /\bpalmitoyl\b[\w -]*\bpeptide|\bpeptides?\b/i, label: "Peptides", concerns: ["fine_lines"] },
  { words: /\bcentella\b|\bmadecassoside\b|\bcica\b/i, label: "Centella Asiatica", concerns: ["redness"] },
  { words: /\bhyaluron\w*/i, label: "Hyaluronic Acid", concerns: ["dryness"] },
  { words: /\bceramide\b/i, label: "Ceramide", concerns: ["dryness"] },
  { words: /\bpanthenol\b|panthénol/i, label: "Panthenol", concerns: ["dryness"] },
  { words: /\bsqualane\b/i, label: "Squalane", concerns: ["dryness"] },
];

/** What a kind of product is chosen for when nothing else is known. Only where the kind itself says so. */
const BY_CATEGORY: Partial<Record<NonNullable<ProductExtraction["category"]>, SkinConcern[]>> = {
  eye_cream: ["dark_circles", "puffiness"],
  moisturizer: ["dryness"],
};

/** The known ingredient a product has for a concern, as written in its list (else its usual name). */
function ingredientFor(facts: Facts, concern: SkinConcern): string | null {
  for (const known of KNOWN_FOR) {
    if (!known.concerns.includes(concern)) continue;
    const listed = facts.ingredients.find((ingredient) => known.words.test(ingredient));
    if (listed) return listed;
    if (facts.name) {
      const match = known.words.exec(facts.name);
      if (match) return match[0];
    }
  }
  return null;
}

/**
 * What this product's simulation shows; null when nothing says what the product is for (it then
 * goes the longer way: the skin described, and the relevance judged by a model). What is stated
 * wins; ingredients are asked only without it, and the category last.
 */
export function focusOf(facts: Facts): SimulationFocus | null {
  const eyes = facts.category === "eye_cream";
  const fits = (concern: SkinConcern) => !eyes || EYE_CONCERNS.includes(concern);
  const inOrder = (concerns: Iterable<SkinConcern>) => {
    const wanted = new Set(concerns);
    // An eye product reads eyes first; elsewhere the app's own order.
    return (eyes ? EYE_CONCERNS : PROFILE_CONCERNS).filter((concern) => wanted.has(concern) && fits(concern)).slice(0, MAX_FOCUS);
  };

  let basis: FocusBasis = "stated";
  let concerns = inOrder((facts.concerns ?? []).filter(isSkinConcern));
  if (concerns.length === 0) {
    basis = "ingredient";
    const words = [facts.name ?? "", ...facts.ingredients];
    concerns = inOrder(KNOWN_FOR.filter((known) => words.some((word) => known.words.test(word))).flatMap((known) => known.concerns));
  }
  if (concerns.length === 0) {
    basis = "category";
    concerns = inOrder((facts.category && BY_CATEGORY[facts.category]) ?? []);
  }
  if (concerns.length === 0) return null;
  return {
    zone: eyes ? "eyes" : "face",
    concerns: concerns.map((concern) => ({
      concern,
      areas: eyes ? ["under_eyes"] : DEFAULT_AREAS[concern],
      basis,
      ingredient: ingredientFor(facts, concern),
    })),
  };
}

/** The same for a product as the catalog stores it (the admin sees it before saying "Yes, simulate"). */
export const catalogFocus = (product: { name: string; categoryId: string; ingredients: readonly string[]; concerns: readonly string[] }) =>
  focusOf({ name: product.name, category: CATEGORY_OF[product.categoryId] ?? "other", ingredients: [...product.ingredients], concerns: product.concerns });

// ---- The person's answers ------------------------------------------------------------------------

/** "How much of it do you have?" */
export const FOCUS_LEVELS = ["none", "mild", "moderate", "high"] as const;
export type FocusLevel = (typeof FOCUS_LEVELS)[number];
export type FocusAnswers = Partial<Record<SkinConcern, FocusLevel>>;

/** The answers from the app, checked against the focus: every concern answered, or null. */
export function parseFocusAnswers(input: unknown, focus: SimulationFocus): FocusAnswers | null {
  if (typeof input !== "object" || input === null) return null;
  const answers: FocusAnswers = {};
  for (const { concern } of focus.concerns) {
    const level = FOCUS_LEVELS.find((value) => value === (input as Record<string, unknown>)[concern]);
    if (!level) return null;
    answers[concern] = level;
  }
  return answers;
}

/** The skin the simulation starts from: the concerns the person has, where this product works. Empty when none. */
export function focusProfile(focus: SimulationFocus, answers: FocusAnswers): ProfileConcern[] {
  return focus.concerns.flatMap(({ concern, areas }) => {
    const level = answers[concern];
    return isSeverity(level) ? [{ concern, severity: level, score: SEVERITY_SCORE[level], areas, visual: null }] : [];
  });
}

/** Starting answers: what the person's own skin description already says, else a middle one to change. */
export function suggestedAnswers(focus: SimulationFocus, profile: readonly Pick<ProfileConcern, "concern" | "severity">[]): FocusAnswers {
  return Object.fromEntries(
    focus.concerns.flatMap(({ concern }) => {
      const known = profile.find((entry) => entry.concern === concern)?.severity;
      return known ? [[concern, known satisfies Severity]] : [];
    }),
  );
}

// ---- What a model used to be asked -----------------------------------------------------------------

const MATCH: Record<FocusBasis, { match: number; evidence: "ingredient" | "claim" | "category" }> = {
  ingredient: { match: 88, evidence: "ingredient" },
  stated: { match: 65, evidence: "claim" },
  category: { match: 35, evidence: "category" },
};

/** The words the relevance and the day lines are written with (the locale files' `focus`). */
export type FocusWords = {
  noteIngredient: string;
  noteStated: string;
  noteCategory: string;
  summary: string;
  today: string;
  unchanged: string;
  little: string;
  clear: string;
  strong: string;
};

/** Arabic writes its own comma. */
const commaOf = (words: FocusWords) => (/[\u0600-\u06ff]/.test(words.today) ? "، " : ", ");
const fill = (text: string, values: Record<string, string>) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? "");

/**
 * How relevant the product is to each answered concern, from its facts alone. A product rinsed off
 * within a minute, or meant to prevent (sunscreen), is held lower, as the model was told to.
 */
export function focusRelevance(
  facts: Facts & Pick<ProductExtraction, "claims">,
  profile: ProfileConcern[],
  words: FocusWords,
  names: Record<SkinConcern, string>,
  score: (concerns: Relevance["concerns"], profile: ProfileConcern[]) => number,
): Relevance {
  const focus = focusOf(facts);
  const hold = facts.category === "cleanser" ? 0.6 : facts.category === "sunscreen" ? 0.5 : 1;
  const concerns: Relevance["concerns"] = profile.map(({ concern }) => {
    const known = focus?.concerns.find((entry) => entry.concern === concern);
    if (!known) return { concern, match: 0, evidence: "none", basis: [], note: "" };
    // A stated purpose with an ingredient to back it counts as the ingredient does.
    const how: FocusBasis = known.ingredient ? "ingredient" : known.basis;
    const { match, evidence } = MATCH[how];
    const note = how === "ingredient" ? words.noteIngredient : how === "stated" ? words.noteStated : words.noteCategory;
    return {
      concern,
      match: Math.round(match * hold),
      evidence,
      basis: known.ingredient ? [known.ingredient] : how === "stated" ? facts.claims.slice(0, 1) : [],
      note: fill(note, { ingredient: known.ingredient ?? "" }),
    };
  });
  return {
    score: score(concerns, profile),
    targeted: concerns.filter((entry) => entry.match >= 40).length,
    concerns,
    summary: fill(words.summary, { concerns: profile.map((entry) => names[entry.concern]).join(commaOf(words)) }),
  };
}

/**
 * What Day 0 shows, without looking at it again: it was made from these very answers. Read as one
 * soft feature per concern and area, so the plan names real places and the check has something to
 * measure. (Day 0 that is the untouched photo is still read by the vision model.)
 */
export function focusInventory(profile: ProfileConcern[], looks: (concern: SkinConcern) => string): ReferenceInventory {
  return {
    version: 1,
    features: profile.map((entry, i) => ({
      id: `f${i + 1}`,
      concern: entry.concern,
      area: entry.areas.find((area) => area !== "t_zone" && area !== "whole_face") ?? "cheeks",
      count: null,
      visibility: entry.score,
      description: looks(entry.concern),
      box: null,
    })),
  };
}

/** The line under each day, from the plan: honest about a day that changes nothing. */
export function focusSummaries(
  profile: ProfileConcern[],
  plan: SimulationPlan,
  words: FocusWords,
  names: Record<SkinConcern, string>,
): Record<"day0" | "day30" | "day60" | "day90", string> {
  const list = (concerns: SkinConcern[]) => concerns.map((concern) => names[concern]).join(commaOf(words));
  const line = (day: 30 | 60 | 90) => {
    const changes = plan.days[day].changes;
    if (changes.length === 0) return words.unchanged;
    const most = Math.max(...changes.map((change) => change.reduction));
    return fill(most >= 0.45 ? words.strong : most >= 0.3 ? words.clear : words.little, { concerns: list(changes.map((change) => change.concern)) });
  };
  return { day0: fill(words.today, { concerns: list(profile.map((entry) => entry.concern)) }), day30: line(30), day60: line(60), day90: line(90) };
}
