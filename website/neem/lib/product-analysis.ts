// Copied from src/lib/product-analysis.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Shared by the app and the server: no app-only imports (the server's tests run it in plain Node).
import { type LabelDirections, parseUsagePlan } from "./routine-schedule.ts";
import { isSkinConcern, type SkinConcern } from "./skin-concerns.ts";
import type { ProfileConcern } from "./skin-profile.ts";

export const PRODUCT_CATEGORIES = [
  "cleanser",
  "toner",
  "serum",
  "moisturizer",
  "sunscreen",
  "exfoliant",
  "mask",
  "spot_treatment",
  "face_oil",
  "eye_cream",
  "other",
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

/**
 * What could be read from the photos. Facts only: nothing here is inferred from the product's name,
 * except `usage`, the AI's usage plan (the label's directions, else a recommendation for the product).
 */
export type ProductExtraction = {
  /**
   * identified: brand and name read; partial: some of it read; unreadable: nothing usable read;
   * not_skincare: the photo shows something that isn't a face skincare product.
   */
  status: "identified" | "partial" | "unreadable" | "not_skincare";
  brand: string | null;
  name: string | null;
  category: ProductCategory | null;
  /** Net size as printed, e.g. "236 ml". */
  size: string | null;
  /** Ingredients readable on the label, in INCI as printed, in label order. Empty when not visible. */
  ingredients: string[];
  /** Active ingredients named on the label (in the list or as a printed claim), with any printed strength. */
  actives: { name: string; strength: string | null }[];
  /** Benefits the packaging states, in the user's language, phrased as the label's claims. */
  claims: string[];
  /** Skin concerns it is stated to be for: the catalog's reviewed ones, or those the packaging names. Absent on older scans. */
  concerns?: SkinConcern[];
  /** How sure the reading is: only "high" earns the Verified badge and the shared catalog. */
  confidence: "high" | "medium" | "low";
  /** Where the information came from (catalog: a marketplace listing's reviewed facts). */
  source: "photo" | "manual" | "catalog";
  /**
   * How often and when to use it: the printed directions when legible, else the AI's
   * recommendation for the product's type and actives. Absent on products read before plans existed.
   */
  usage?: LabelDirections | null;
};

/** Fields the analysis could not confirm from the label; shown as "not verified". */
export type UnverifiedField = "brand" | "name" | "category" | "ingredients" | "actives" | "claims";

export function unverifiedFields(p: ProductExtraction): UnverifiedField[] {
  const missing: UnverifiedField[] = [];
  if (!p.brand) missing.push("brand");
  if (!p.name) missing.push("name");
  if (!p.category) missing.push("category");
  if (p.ingredients.length === 0) missing.push("ingredients");
  if (p.actives.length === 0) missing.push("actives");
  if (p.claims.length === 0) missing.push("claims");
  return missing;
}

/** The Verified badge: brand and name read with high confidence from the photo itself. */
export const isVerified = (p: ProductExtraction) =>
  p.source === "photo" && p.status === "identified" && p.confidence === "high" && !!p.brand && !!p.name;

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().replace(/\s+/g, " ").slice(0, max) : null;

const textList = (value: unknown, maxItems: number, maxLength: number) =>
  Array.isArray(value)
    ? [...new Set(value.map((v) => text(v, maxLength)).filter((v): v is string => v !== null))].slice(0, maxItems)
    : [];

const STATUSES = ["identified", "partial", "unreadable", "not_skincare"] as const;
const CONFIDENCES = ["high", "medium", "low"] as const;

/**
 * Validates the vision model's reading. Keeps only well-formed fields, drops actives that
 * neither appear in the readable ingredient list nor were printed as claims, and downgrades the
 * status when the fields don't support it (e.g. "identified" without a name).
 */
export function parseProductExtraction(input: unknown, source: "photo" | "manual"): ProductExtraction | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  let status = STATUSES.find((s) => s === raw.status) ?? null;
  if (!status) return null;

  const brand = text(raw.brand, 80);
  const name = text(raw.name, 120);
  const category = PRODUCT_CATEGORIES.find((c) => c === raw.category) ?? null;
  const ingredients = textList(raw.ingredients, 80, 80);
  const claims = textList(raw.claims, 6, 140);
  const lowerIngredients = ingredients.map((i) => i.toLowerCase());
  const claimText = claims.join(" ").toLowerCase();
  const actives = (Array.isArray(raw.actives) ? raw.actives : [])
    .map((a) => (typeof a === "object" && a !== null ? (a as Record<string, unknown>) : {}))
    .map((a) => ({ name: text(a.name, 60), strength: text(a.strength, 20) }))
    .filter((a): a is { name: string; strength: string | null } => a.name !== null)
    // An active must be backed by what was read: the ingredient list, a printed claim or the name.
    .filter((a) => {
      const n = a.name.toLowerCase();
      return (
        lowerIngredients.some((i) => i.includes(n) || n.includes(i)) ||
        claimText.includes(n) ||
        (name ?? "").toLowerCase().includes(n)
      );
    })
    .slice(0, 8);
  let confidence = CONFIDENCES.find((c) => c === raw.confidence) ?? "low";

  if (status === "identified" && (!brand || !name)) status = name || brand ? "partial" : "unreadable";
  if (status === "partial" && !brand && !name && ingredients.length === 0) status = "unreadable";
  if (status !== "identified" && confidence === "high") confidence = "medium";

  return {
    status,
    brand,
    name,
    category,
    size: text(raw.size, 24),
    ingredients: status === "not_skincare" ? [] : ingredients,
    actives: status === "not_skincare" ? [] : actives,
    claims: status === "not_skincare" ? [] : claims,
    // What a pack is for has to stand on something printed on it.
    concerns:
      status !== "not_skincare" && Array.isArray(raw.concerns) && (claims.length > 0 || ingredients.length > 0) ? [...new Set(raw.concerns.filter(isSkinConcern))].slice(0, 6) : [],
    confidence,
    source,
    usage: status === "identified" || status === "partial" ? parseUsagePlan(raw.usage) : null,
  };
}

/** Catalog key for a product: brand + name, lowercased, accents and punctuation dropped. */
export function normalizedProductKey(brand: string | null, name: string) {
  const norm = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return `${norm(brand ?? "")}|${norm(name)}`;
}

// ---- Reports ------------------------------------------------------------------------------------

/** What can be wrong with an analysis: the wrong product, wrong facts, offensive, something else. */
export const PRODUCT_REPORT_ISSUES = ["product", "inaccurate", "offensive", "other"] as const;
export type ProductReportIssue = (typeof PRODUCT_REPORT_ISSUES)[number];
export const PRODUCT_REPORT_NOTE_MAX = 2000;

/** A report's body, checked; null when the issue isn't one of the choices. */
export function parseProductReport(body: Record<string, unknown> | null): { issue: ProductReportIssue; note: string | null } | null {
  const issue = PRODUCT_REPORT_ISSUES.find((value) => value === body?.issue);
  if (!issue) return null;
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, PRODUCT_REPORT_NOTE_MAX) : "";
  return { issue, note: note || null };
}

// ---- Relevance ---------------------------------------------------------------------------------

/**
 * What a concern's match rests on. ingredient: an active on the label is commonly used for it;
 * claim: the packaging says so; category: only the kind of product suggests it; none: no support.
 */
export const EVIDENCE = ["ingredient", "claim", "category", "none"] as const;
export type Evidence = (typeof EVIDENCE)[number];

/** Highest match each kind of evidence can earn: a weak basis never reads as a strong match. */
export const EVIDENCE_CAP: Record<Evidence, number> = { ingredient: 90, claim: 65, category: 35, none: 5 };

export type ConcernRelevance = {
  concern: SkinConcern;
  /** 0–100, capped by the evidence. */
  match: number;
  evidence: Evidence;
  /** Ingredients or claims from the extraction the match rests on (never anything else). */
  basis: string[];
  /** One short sentence in the user's language. */
  note: string;
};

export type Relevance = {
  /** 0–10 overall, weighted toward the profile's most visible concerns. */
  score: number;
  /** Concerns with at least a partial match (match ≥ 40). */
  targeted: number;
  concerns: ConcernRelevance[];
  /** Two or three sentences in the user's language: why, and what the product isn't designed for. */
  summary: string;
  /** The language the notes and summary were written in. */
  locale?: string;
};

/**
 * Validates the model's relevance answer against the extraction and the profile: one entry per
 * profile concern (missing ones count as unsupported), basis items must come from the label, and
 * each match is capped by its evidence. The overall score is computed here, not by the model.
 */
export function parseRelevance(input: unknown, product: ProductExtraction, profile: ProfileConcern[]): Relevance | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  const items = Array.isArray(raw.concerns) ? raw.concerns : [];
  const labelTerms = [...product.ingredients, ...product.actives.map((a) => a.name), ...product.claims].map((t) =>
    t.toLowerCase(),
  );

  const concerns: ConcernRelevance[] = profile.map(({ concern }) => {
    const found = items.find(
      (i): i is Record<string, unknown> =>
        typeof i === "object" && i !== null && isSkinConcern((i as Record<string, unknown>).concern) && (i as Record<string, unknown>).concern === concern,
    );
    if (!found) return { concern, match: 0, evidence: "none", basis: [], note: "" };
    const basis = textList(found.basis, 4, 80).filter((b) => {
      const lower = b.toLowerCase();
      return labelTerms.some((t) => t.includes(lower) || lower.includes(t));
    });
    let evidence = EVIDENCE.find((e) => e === found.evidence) ?? "none";
    // Ingredient or claim evidence needs something from the label to stand on.
    if ((evidence === "ingredient" || evidence === "claim") && basis.length === 0) {
      evidence = product.category ? "category" : "none";
    }
    if (evidence === "category" && !product.category) evidence = "none";
    const rawMatch = typeof found.match === "number" && Number.isFinite(found.match) ? found.match : 0;
    const match = Math.round(Math.min(EVIDENCE_CAP[evidence], Math.max(0, rawMatch)));
    return { concern, match, evidence, basis, note: text(found.note, 200) ?? "" };
  });

  return {
    score: overallScore(concerns, profile),
    targeted: concerns.filter((c) => c.match >= 40).length,
    concerns,
    summary: text(raw.summary, 400) ?? "",
  };
}

/** 0–10: matches weighted by how strongly each concern shows, so the main concerns count most. */
export function overallScore(concerns: ConcernRelevance[], profile: ProfileConcern[]) {
  let weighted = 0;
  let total = 0;
  for (const c of concerns) {
    const weight = profile.find((p) => p.concern === c.concern)?.score ?? 50;
    weighted += c.match * weight;
    total += weight;
  }
  if (total === 0) return 0;
  // A product that addresses its user's top concerns well reads 8–9/10; nothing reaches 10.
  return Math.min(9, Math.round(((weighted / total) / 100) * 10 * 1.1));
}
