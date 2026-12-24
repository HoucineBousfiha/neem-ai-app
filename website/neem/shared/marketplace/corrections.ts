// Copied from src/shared/marketplace/corrections.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A shop's suggested correction to a catalog product's shared data (PLAN.md 7.2: sellers suggest,
// admins apply). The seller picks what's wrong, types the fix (the description in their own
// language) and may add a note; "something else" needs the note. The same checks run in the app and
// on the server, against the product's current values: a fix that changes nothing is refused.

import { INGREDIENTS_MAX, MAX_INGREDIENTS, PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX, PRODUCT_NAME_MIN, parseInci } from "./listing.ts";
import type { LocalizedText, MarketLocale } from "./localized.ts";

export const CORRECTION_FIELDS = ["name", "category", "description", "ingredients", "other"] as const;
export type CorrectionField = (typeof CORRECTION_FIELDS)[number];
export const isCorrectionField = (value: unknown): value is CorrectionField => CORRECTION_FIELDS.includes(value as CorrectionField);

export const CORRECTION_NOTE_MAX = 500;
/** Open suggestions a shop can have waiting at once (one per product). */
export const MAX_OPEN_CORRECTIONS = 20;

export type CorrectionForm = {
  fields: readonly CorrectionField[];
  name: string;
  categoryId: string;
  description: string;
  ingredients: string;
  note: string;
};

/** What the product says now: the description in the seller's language. */
export type CorrectionCurrent = { name: string; categoryId: string; description: string; ingredients: readonly string[] };

/** The changes kept with the suggestion (product_corrections.changes). */
export type CorrectionChanges = { name?: string; categoryId?: string; description?: LocalizedText; ingredients?: string[] };

export type CorrectionProblem = "missing" | "unchanged" | "too_short" | "too_long";
export type CorrectionProblems = Partial<Record<CorrectionField | "fields" | "note", CorrectionProblem>>;

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item, i) => item.toLowerCase() === b[i]!.toLowerCase());

export function checkCorrectionForm(
  form: CorrectionForm,
  locale: MarketLocale,
  categoryIds: ReadonlySet<string>,
  current: CorrectionCurrent,
): { problems: CorrectionProblems; clean: { changes: CorrectionChanges; note: string | null } | null } {
  const problems: CorrectionProblems = {};
  const fields = new Set(form.fields.filter(isCorrectionField));
  const changes: CorrectionChanges = {};
  if (fields.size === 0) problems.fields = "missing";

  if (fields.has("name")) {
    const name = tidy(form.name);
    if (name.length < PRODUCT_NAME_MIN) problems.name = "too_short";
    else if (name.length > PRODUCT_NAME_MAX) problems.name = "too_long";
    else if (name === tidy(current.name)) problems.name = "unchanged";
    else changes.name = name;
  }
  if (fields.has("category")) {
    if (!categoryIds.has(form.categoryId)) problems.category = "missing";
    else if (form.categoryId === current.categoryId) problems.category = "unchanged";
    else changes.categoryId = form.categoryId;
  }
  if (fields.has("description")) {
    const description = form.description.trim();
    if (!description) problems.description = "missing";
    else if (description.length > PRODUCT_DESCRIPTION_MAX) problems.description = "too_long";
    else if (description === current.description.trim()) problems.description = "unchanged";
    else changes.description = { [locale]: description };
  }
  if (fields.has("ingredients")) {
    const inci = parseInci(form.ingredients);
    if (inci.length === 0) problems.ingredients = "missing";
    else if (form.ingredients.length > INGREDIENTS_MAX || inci.length > MAX_INGREDIENTS) problems.ingredients = "too_long";
    else if (sameList(inci, current.ingredients)) problems.ingredients = "unchanged";
    else changes.ingredients = inci;
  }
  const note = form.note.trim();
  if (note.length > CORRECTION_NOTE_MAX) problems.note = "too_long";
  else if (fields.has("other") && !note) problems.note = "missing";

  return { problems, clean: Object.keys(problems).length === 0 ? { changes, note: note || null } : null };
}
