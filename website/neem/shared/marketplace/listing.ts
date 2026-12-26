// Copied from src/shared/marketplace/listing.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Seller listing (PLAN.md 7.2): what a shop sends to sell a product (its offer: price and stock per
// size) or to add a product the catalog doesn't have yet, and the checks on both. Shared by the app's
// forms and the Expo API so both refuse the same things. Pure.

import { PROFILE_CONCERNS } from "../../lib/skin-concerns.ts";
import { type Centimes, fromMad, isCentimes, toMad } from "./money.ts";

/** The most a price can be, to catch typos (a skincare product above 20 000 MAD is a slip). */
export const MAX_PRICE: Centimes = 2_000_000;
export const MAX_STOCK = 9_999;
export const OFFER_NOTE_MAX = 200;
export const PRODUCT_NAME_MIN = 2;
export const PRODUCT_NAME_MAX = 120;
export const BRAND_NAME_MAX = 60;
export const PRODUCT_DESCRIPTION_MAX = 1_500;
export const INGREDIENTS_MAX = 4_000;
export const MAX_INGREDIENTS = 150;
export const MAX_BENEFITS = 6;
export const BENEFIT_MAX = 140;
export const USAGE_MAX = 600;
export const VARIANT_LABEL_MAX = 30;
export const MAX_VARIANTS = 8;
export const MAX_PRODUCT_PHOTOS = 6;

/** "149", "149,5", "1 250.50" → centimes; "" → null; anything else → NaN (refused by the checks). */
export function parseMadText(text: string): Centimes | null {
  const value = text.trim().replace(/[\s\u00A0]/g, "").replace(",", ".");
  if (value === "") return null;
  return /^\d+(\.\d{1,2})?$/.test(value) ? fromMad(Number(value)) : Number.NaN;
}

/** 14950 → "149,5"; null → "" (the way a seller types it back). */
export const madText = (centimes: Centimes | null) => (centimes === null ? "" : String(toMad(centimes)).replace(".", ","));

/** "12" → 12; "" → 0; anything else → NaN. */
export function parseStockText(text: string): number {
  const value = text.trim();
  if (value === "") return 0;
  return /^\d{1,5}$/.test(value) ? Number(value) : Number.NaN;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

export type PriceProblem = "price" | "compare" | "stock";

/** What is wrong with one size's price and stock, if anything. `compareAtPrice` is the former price. */
export function priceProblem(line: { price: number; compareAtPrice: number | null; stock: number }): PriceProblem | null {
  if (!isCentimes(line.price) || line.price <= 0 || line.price > MAX_PRICE) return "price";
  if (line.compareAtPrice !== null && (!isCentimes(line.compareAtPrice) || line.compareAtPrice <= line.price || line.compareAtPrice > MAX_PRICE)) return "compare";
  if (!Number.isInteger(line.stock) || line.stock < 0 || line.stock > MAX_STOCK) return "stock";
  return null;
}

// ─── An offer on a catalog product ──────────────────────────────────────────────────────────────

export type OfferStatusChoice = "live" | "paused";

export type OfferVariantForm = {
  variantId: string;
  /** False: the shop doesn't sell this size (its price and stock are then ignored). */
  sold: boolean;
  price: number;
  compareAtPrice: number | null;
  stock: number;
};

export type OfferForm = { status: OfferStatusChoice; note: string; variants: OfferVariantForm[] };

export type CleanOfferForm = { status: OfferStatusChoice; note: string; variants: Omit<OfferVariantForm, "sold">[] };

/** `none`: no size is sold. `variant:<id>`: that size's price, former price or stock is wrong. */
export type OfferProblems = Partial<Record<"none" | "note" | `variant:${string}`, string>>;

/**
 * The fields to fix (empty when the offer can be saved) and the cleaned offer, holding only the sizes
 * the shop sells. `variantIds` lists the product's sizes.
 */
export function checkOfferForm(form: OfferForm, variantIds: ReadonlySet<string>): { problems: OfferProblems; clean: CleanOfferForm | null } {
  const problems: OfferProblems = {};
  const sold = form.variants.filter((variant) => variant.sold && variantIds.has(variant.variantId));
  const seen = new Set<string>();
  if (sold.length === 0) problems.none = "missing";
  for (const variant of sold) {
    if (seen.size === seen.add(variant.variantId).size) problems.none = "duplicate";
    const problem = priceProblem(variant);
    if (problem) problems[`variant:${variant.variantId}`] = problem;
  }
  const note = form.note.trim();
  if (note.length > OFFER_NOTE_MAX) problems.note = "too_long";
  if (Object.keys(problems).length > 0) return { problems, clean: null };
  return {
    problems,
    clean: {
      status: form.status === "paused" ? "paused" : "live",
      note,
      variants: sold.map(({ variantId, price, compareAtPrice, stock }) => ({ variantId, price, compareAtPrice, stock })),
    },
  };
}

// ─── A product the catalog doesn't have yet ─────────────────────────────────────────────────────

export type NewVariantForm = { label: string; price: number; compareAtPrice: number | null; stock: number };

export type NewProductForm = {
  /** An existing brand, or null with `brandName` for one the catalog doesn't know yet. */
  brandId: string | null;
  brandName: string;
  name: string;
  categoryId: string;
  description: string;
  /** The INCI list as printed on the label, comma-separated; "" when the seller doesn't have it. */
  ingredients: string;
  /** What the pack says it does, one per line; "" when left out. */
  benefits: string;
  /** Skin concerns the pack names (the same ids as skin profiles). */
  concerns: string[];
  /** How to use it, as the pack says; "" when left out. */
  usage: string;
  /** Uploaded photos (ImageKit file ids), the first one is the main photo. */
  photos: string[];
  variants: NewVariantForm[];
  note: string;
};

export type NewProductField = "brand" | "name" | "category" | "description" | "ingredients" | "benefits" | "usage" | "photos" | "variants" | "note";

export type NewProductProblems = Partial<Record<NewProductField | `variant:${number}`, string>>;

export type CleanNewProductForm = Omit<NewProductForm, "ingredients" | "benefits"> & { ingredients: string[]; benefits: string[] };

/** "Aqua, Glycerin , Niacinamide." → ["Aqua", "Glycerin", "Niacinamide"]. */
export function parseInci(text: string): string[] {
  return text
    .split(/[,;\n]/)
    .map((part) => tidy(part).replace(/\.$/, ""))
    .filter((part) => part.length > 0);
}

/** "• Hydrates\n- Soothes" → ["Hydrates", "Soothes"]. */
export function parseBenefits(text: string): string[] {
  return text
    .split("\n")
    .map((line) => tidy(line.replace(/^\s*[-•*–]\s+/, "")))
    .filter((line) => line.length > 0);
}

/** "30ml", "30 ML" → "30 ml": sizes read the same whoever typed them. */
export function tidyVariantLabel(label: string): string {
  return tidy(label)
    .replace(/(\d)\s*(ml|g|kg|l|oz|pcs)\b/gi, (_, digit: string, unit: string) => `${digit} ${unit.toLowerCase()}`)
    .replace(/(\d),(\d)/g, "$1.$2");
}

/** "30 ml" → { value: 30, unit: "ml" }; anything else → nulls. */
export function parseVariantSize(label: string): { value: number | null; unit: string | null } {
  const match = /^(\d{1,5})\s(ml|g|pcs)$/.exec(label);
  return match ? { value: Number(match[1]), unit: match[2]! } : { value: null, unit: null };
}

/**
 * The fields to fix (empty when the product can be sent for review) and the cleaned form.
 * `categories` lists the category ids a product can take.
 */
export function checkNewProductForm(
  form: NewProductForm,
  categories: ReadonlySet<string>,
): { problems: NewProductProblems; clean: CleanNewProductForm | null } {
  const problems: NewProductProblems = {};
  const brandName = tidy(form.brandName);
  if (!form.brandId && (brandName.length < 2 || brandName.length > BRAND_NAME_MAX)) problems.brand = "missing";
  const name = tidy(form.name);
  if (name.length < PRODUCT_NAME_MIN) problems.name = "too_short";
  else if (name.length > PRODUCT_NAME_MAX) problems.name = "too_long";
  if (!categories.has(form.categoryId)) problems.category = "missing";
  const description = form.description.trim();
  if (description.length > PRODUCT_DESCRIPTION_MAX) problems.description = "too_long";
  const ingredients = parseInci(form.ingredients);
  if (form.ingredients.length > INGREDIENTS_MAX || ingredients.length > MAX_INGREDIENTS) problems.ingredients = "too_long";
  const benefits = parseBenefits(form.benefits);
  if (benefits.length > MAX_BENEFITS || benefits.some((benefit) => benefit.length > BENEFIT_MAX)) problems.benefits = "too_long";
  const usage = form.usage.trim();
  if (usage.length > USAGE_MAX) problems.usage = "too_long";
  const concerns = PROFILE_CONCERNS.filter((concern) => form.concerns.includes(concern));
  if (form.photos.length === 0) problems.photos = "missing";
  else if (form.photos.length > MAX_PRODUCT_PHOTOS || new Set(form.photos).size !== form.photos.length) problems.photos = "too_many";

  const variants = form.variants.map((variant) => ({ ...variant, label: tidyVariantLabel(variant.label) }));
  const labels = new Set<string>();
  if (variants.length === 0) problems.variants = "missing";
  else if (variants.length > MAX_VARIANTS) problems.variants = "too_many";
  variants.forEach((variant, index) => {
    const key = variant.label.toLowerCase();
    if (variant.label.length === 0 || variant.label.length > VARIANT_LABEL_MAX) problems[`variant:${index}`] = "label";
    else if (labels.size === labels.add(key).size) problems[`variant:${index}`] = "duplicate";
    else {
      const problem = priceProblem(variant);
      if (problem) problems[`variant:${index}`] = problem;
    }
  });
  const note = form.note.trim();
  if (note.length > OFFER_NOTE_MAX) problems.note = "too_long";

  if (Object.keys(problems).length > 0) return { problems, clean: null };
  return {
    problems,
    clean: { ...form, brandId: form.brandId, brandName, name, description, ingredients, benefits, concerns, usage, variants, note },
  };
}

/** Categories whose products change how facial skin looks over weeks, so a simulation can show it. */
const SIMULATABLE_CATEGORIES = new Set(["serums", "moisturisers", "sunscreen", "treatments", "exfoliants", "eye-care"]);

/**
 * The first guess at whether a new product can be simulated, from its category alone. The AI refines
 * it in the background and an admin decides (PLAN.md 7.2): this only proposes.
 */
export function proposedSimulation(categoryId: string): "proposed_yes" | "proposed_no" {
  return SIMULATABLE_CATEGORIES.has(categoryId) ? "proposed_yes" : "proposed_no";
}

// ─── How a listing reads in the seller's list ───────────────────────────────────────────────────

export type ListingState = "live" | "paused" | "sold_out" | "in_review" | "rejected" | "shop_pending" | "hidden";

/**
 * The one word a seller sees on a listing, the most pressing first: a refused or hidden product, a
 * product still in review, a shop still in review, then paused, sold out or live.
 */
export function listingState(input: {
  productStatus: "pending_review" | "published" | "rejected" | "hidden";
  offerStatus: "live" | "paused" | "hidden";
  shopApproved: boolean;
  available: number;
}): ListingState {
  if (input.productStatus === "rejected") return "rejected";
  if (input.productStatus === "hidden" || input.offerStatus === "hidden") return "hidden";
  if (input.productStatus === "pending_review") return "in_review";
  if (input.offerStatus === "paused") return "paused";
  if (!input.shopApproved) return "shop_pending";
  return input.available > 0 ? "live" : "sold_out";
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** A shop's own product matching a search that buyers can't find now, so its seller is told why (PLAN.md 7.13). */
export function unfoundListing<T extends { name: string; brand: string; state: ListingState }>(listings: readonly T[], search: string): T | null {
  const words = plain(search).split(/\s+/).filter(Boolean);
  if (words.join("").length < 2) return null;
  return listings.find((item) => item.state !== "live" && words.every((word) => plain(`${item.brand} ${item.name}`).includes(word))) ?? null;
}
