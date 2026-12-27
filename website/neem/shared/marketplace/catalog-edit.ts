// Copied from src/shared/marketplace/catalog-edit.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// An admin's edit of a catalog product's shared data (PLAN.md 7.2, the dashboard's Catalog
// section): the same checks wherever the edit is read. The slug never changes, so links stay valid.

import { PROFILE_CONCERNS } from "../../lib/skin-concerns.ts";
import { INGREDIENTS_MAX, MAX_INGREDIENTS, PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX, PRODUCT_NAME_MIN, parseInci } from "./listing.ts";
import { type LocalizedText, MARKET_LOCALES } from "./localized.ts";

export const INGREDIENT_SOURCES = ["label", "brand", "seller", "admin"] as const;
export type IngredientSource = (typeof INGREDIENT_SOURCES)[number];

export type CatalogEdit = {
  name: string;
  categoryId: string;
  description: LocalizedText;
  /** null: no ingredient list. */
  ingredients: { inci: string[]; source: IngredientSource } | null;
  /** What it is for: what its simulation asks about and shows (lib/simulation-focus.ts). */
  concerns: string[];
  simulation: "eligible" | "ineligible";
};

export type CatalogEditProblem = "name" | "category" | "description" | "ingredients" | "concerns" | "simulation";

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Reads `{ name, categoryId, description: { en?, fr?, ar? }, ingredients: string, ingredientSource,
 * concerns: string[], simulation }`. The ingredients come as text (commas, semicolons or lines), as on the label.
 */
export function checkCatalogEdit(body: unknown, categoryIds: ReadonlySet<string>): { ok: true; edit: CatalogEdit } | { ok: false; problem: CatalogEditProblem } {
  if (!isRecord(body)) return { ok: false, problem: "name" };
  const name = typeof body.name === "string" ? tidy(body.name) : "";
  if (name.length < PRODUCT_NAME_MIN || name.length > PRODUCT_NAME_MAX) return { ok: false, problem: "name" };
  const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
  if (!categoryIds.has(categoryId)) return { ok: false, problem: "category" };

  const description: LocalizedText = {};
  if (body.description !== undefined && !isRecord(body.description)) return { ok: false, problem: "description" };
  for (const locale of MARKET_LOCALES) {
    const value = isRecord(body.description) ? body.description[locale] : undefined;
    if (value === undefined || value === null) continue;
    if (typeof value !== "string" || value.trim().length > PRODUCT_DESCRIPTION_MAX) return { ok: false, problem: "description" };
    if (value.trim()) description[locale] = value.trim();
  }

  const text = typeof body.ingredients === "string" ? body.ingredients : "";
  if (body.ingredients !== undefined && body.ingredients !== null && typeof body.ingredients !== "string") return { ok: false, problem: "ingredients" };
  const inci = parseInci(text);
  if (text.length > INGREDIENTS_MAX || inci.length > MAX_INGREDIENTS) return { ok: false, problem: "ingredients" };
  const source = body.ingredientSource;
  if (inci.length > 0 && !INGREDIENT_SOURCES.includes(source as IngredientSource)) return { ok: false, problem: "ingredients" };

  const named = body.concerns;
  if (!Array.isArray(named) || !named.every((concern) => (PROFILE_CONCERNS as readonly unknown[]).includes(concern))) return { ok: false, problem: "concerns" };
  const concerns = PROFILE_CONCERNS.filter((concern) => named.includes(concern));

  if (body.simulation !== "eligible" && body.simulation !== "ineligible") return { ok: false, problem: "simulation" };
  return {
    ok: true,
    edit: { name, categoryId, description, ingredients: inci.length > 0 ? { inci, source: source as IngredientSource } : null, concerns, simulation: body.simulation },
  };
}
