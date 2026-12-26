// Copied from src/shared/marketplace/product-draft.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The AI Product Studio (PLAN.md 7.6, P2): a new product drafted from the seller's photos. The AI
// reads the packaging; this module decides what of its answer is kept. Nothing is invented: a
// benefit, a skin concern, directions or a size must quote words printed on the pack, ingredients must
// come from a photo of the list, and what stays uncertain is flagged until the seller confirms it.
// Shared by the API, the app's form and the website's. Pure.

import { PROFILE_CONCERNS } from "../../lib/skin-concerns.ts";
import { BENEFIT_MAX, BRAND_NAME_MAX, INGREDIENTS_MAX, MAX_BENEFITS, MAX_INGREDIENTS, MAX_VARIANTS, PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX, tidyVariantLabel, USAGE_MAX, VARIANT_LABEL_MAX } from "./listing.ts";

export const DRAFT_FIELDS = ["brand", "name", "category", "description", "ingredients", "benefits", "concerns", "usage"] as const;
export type DraftField = (typeof DRAFT_FIELDS)[number];

/** What the form holds for these fields; `benefits` is one per line, `ingredients` the list as text. */
export type DraftValues = {
  brandId: string | null;
  brandName: string;
  name: string;
  categoryId: string;
  description: string;
  ingredients: string;
  benefits: string;
  concerns: string[];
  usage: string;
};

export type ProductDraft = {
  /** `unreadable`: no usable text. `not_skincare`: the photos show something else. */
  status: "read" | "unreadable" | "not_skincare";
  values: DraftValues;
  sizes: string[];
  /** Filled in, but the seller must confirm it against the pack. */
  check: DraftField[];
  /** The photos' best order (indexes of the ones sent), the clearest front first. */
  photoOrder: number[];
  /** Whether the AI would let buyers simulate it; an admin decides. Null when it couldn't tell. */
  simulatable: boolean | null;
};

export const NO_VALUES: DraftValues = { brandId: null, brandName: "", name: "", categoryId: "", description: "", ingredients: "", benefits: "", concerns: [], usage: "" };

/** Letters and digits only, so line breaks, accents, case and punctuation don't matter. */
const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%]+/gu, " ")
    .trim();

/** Whether these words are printed on the pack, as whole words. */
export function isPrinted(quote: string, label: string): boolean {
  const words = plain(quote);
  return words.length >= 2 && ` ${plain(label)} `.includes(` ${words} `);
}

const PERCENT = /\d+(?:[.,]\d+)?\s*[%٪]/g;
const percents = (text: string) => (text.match(PERCENT) ?? []).map((part) => part.replace(/\s/g, "").replace(",", ".").replace("٪", "%"));

/** Whether the text gives a concentration the pack doesn't. */
export function inventsStrength(text: string, label: string): boolean {
  const printed = new Set(percents(label));
  return percents(text).some((part) => !printed.has(part));
}

type Raw = Record<string, unknown>;
const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number) => {
  const tidy = typeof value === "string" ? value.trim().replace(/[ \t]+/g, " ") : "";
  return tidy.length <= max ? tidy : "";
};
const list = (value: unknown) => (Array.isArray(value) ? value.filter(isRaw) : []);

/** The AI's answer as a draft, or null when it isn't one. `categories`: the ids a product can take. */
export function parseProductDraft(json: unknown, { categories, photoCount }: { categories: ReadonlySet<string>; photoCount: number }): ProductDraft | null {
  if (!isRaw(json) || (json.status !== "read" && json.status !== "unreadable" && json.status !== "not_skincare")) return null;
  const photoOrder = orderOf(json.photo_order, photoCount);
  if (json.status !== "read") return { status: json.status, values: NO_VALUES, sizes: [], check: [], photoOrder, simulatable: null };

  const label = typeof json.label_text === "string" ? json.label_text : "";
  const quoted = (item: Raw) => typeof item.quote === "string" && isPrinted(item.quote, label);
  const check = new Set<DraftField>();

  const brandName = text(json.brand, BRAND_NAME_MAX);
  if (brandName && (json.brand_sure !== true || !isPrinted(brandName, label))) check.add("brand");
  const name = text(json.name, PRODUCT_NAME_MAX);
  if (name && (json.name_sure !== true || !isPrinted(name, label))) check.add("name");
  const categoryId = typeof json.category === "string" && categories.has(json.category) ? json.category : "";
  if (categoryId && json.category_sure !== true) check.add("category");

  // Read from a photo that shows the list, never from what the AI knows of the product.
  const listPhoto = json.ingredients_photo;
  const seesList = Number.isInteger(listPhoto) && (listPhoto as number) >= 1 && (listPhoto as number) <= photoCount;
  const inci = seesList && Array.isArray(json.ingredients) ? json.ingredients.flatMap((item) => text(item, 120).replace(/[,;\n]/g, " ").trim() || []).slice(0, MAX_INGREDIENTS) : [];
  const joined = inci.join(", ");
  const ingredients = joined.length <= INGREDIENTS_MAX ? joined : "";
  if (ingredients && json.ingredients_complete !== true) check.add("ingredients");

  // The AI's own words, whatever it read: always confirmed, and dropped if it adds a strength.
  const written = text(json.description, PRODUCT_DESCRIPTION_MAX);
  const description = inventsStrength(written, `${label} ${joined}`) ? "" : written;
  if (description) check.add("description");

  const fromPack = (item: Raw, max: number) => {
    const value = text(item.text, max).replace(/\n/g, " ");
    return value && quoted(item) && !inventsStrength(value, label) ? value : "";
  };
  const benefits = [...new Set(list(json.benefits).map((item) => fromPack(item, BENEFIT_MAX)))].filter(Boolean).slice(0, MAX_BENEFITS);
  const usage = isRaw(json.usage) ? fromPack(json.usage, USAGE_MAX) : "";
  const concerns = [...new Set(list(json.concerns).filter(quoted).map((item) => item.id))].filter((id): id is string => (PROFILE_CONCERNS as readonly unknown[]).includes(id));
  // The words are printed, but which concern they mean is the AI's reading.
  if (concerns.length > 0) check.add("concerns");

  const sizes = [...new Set(list(json.sizes).filter(quoted).map((item) => tidyVariantLabel(text(item.label, VARIANT_LABEL_MAX))))].filter(Boolean).slice(0, MAX_VARIANTS);

  return {
    status: brandName || name ? "read" : "unreadable",
    values: { brandId: null, brandName, name, categoryId, description, ingredients, benefits: benefits.join("\n"), concerns, usage },
    sizes,
    check: DRAFT_FIELDS.filter((field) => check.has(field)),
    photoOrder,
    simulatable: typeof json.simulatable === "boolean" ? json.simulatable : null,
  };
}

/** Photo numbers (from 1) as indexes, when they name each photo once; else the order they came in. */
function orderOf(value: unknown, count: number): number[] {
  const given = Array.isArray(value) ? value.map((item) => Number(item) - 1) : [];
  const whole = given.length === count && new Set(given).size === count && given.every((index) => Number.isInteger(index) && index >= 0 && index < count);
  return whole ? given : Array.from({ length: count }, (_, index) => index);
}

// ─── The form while the seller goes through it ──────────────────────────────────────────────────

/** `touched`: typed or confirmed by the seller, so a draft never changes it. */
export type DraftForm = { values: DraftValues; touched: readonly DraftField[]; check: readonly DraftField[] };

export const newDraftForm = (name = ""): DraftForm => ({ values: { ...NO_VALUES, name }, touched: [], check: [] });

const KEYS: Record<DraftField, (keyof DraftValues)[]> = {
  brand: ["brandId", "brandName"],
  name: ["name"],
  category: ["categoryId"],
  description: ["description"],
  ingredients: ["ingredients"],
  benefits: ["benefits"],
  concerns: ["concerns"],
  usage: ["usage"],
};

const isEmpty = (values: DraftValues, field: DraftField) => KEYS[field].every((key) => !values[key] || values[key].length === 0);

/** Fills what the seller hasn't typed; a field the photos don't give keeps what it had. */
export function applyDraft(form: DraftForm, draft: Pick<ProductDraft, "values" | "check">): DraftForm {
  const filled = DRAFT_FIELDS.filter((field) => !form.touched.includes(field) && !isEmpty(draft.values, field));
  const taken = Object.fromEntries(filled.flatMap((field) => KEYS[field].map((key) => [key, draft.values[key]])));
  return {
    values: { ...form.values, ...taken },
    touched: form.touched,
    check: DRAFT_FIELDS.filter((field) => (filled.includes(field) ? draft.check.includes(field) : form.check.includes(field))),
  };
}

/** The seller changed a field: it's theirs now, and nothing is left to confirm. */
export function editDraft(form: DraftForm, field: DraftField, change: Partial<DraftValues>): DraftForm {
  return { ...confirmDraft(form, field), values: { ...form.values, ...change } };
}

export function confirmDraft(form: DraftForm, field: DraftField): DraftForm {
  return { ...form, touched: form.touched.includes(field) ? form.touched : [...form.touched, field], check: form.check.filter((other) => other !== field) };
}
