// Copied from src/shared/marketplace/promotions.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A shop's promotions (PLAN.md 7.6): a percentage off some of its products between two days. The
// database works out each price from the same rules (the view offer_variants_now), so a promotion
// starts and ends by itself; here are the checks on a new one and what its screens show. Pure.

import type { Centimes } from "./money.ts";
import { addDays, SALES_TIME_ZONE } from "./sales.ts";

export const MIN_PROMO_PERCENT = 5;
export const MAX_PROMO_PERCENT = 70;
/** A price "on offer" for longer is simply the price. */
export const MAX_PROMO_DAYS = 30;
/** How far ahead one can be planned. */
export const MAX_PROMO_AHEAD_DAYS = 60;
export const MAX_PROMO_PRODUCTS = 200;
/** One tap each; any other percentage can be typed. */
export const PROMO_PERCENTS = [10, 15, 20, 30, 50] as const;
/** How long it runs, one tap each; other days can be chosen. */
export const PROMO_LENGTHS = [3, 7, 14, 30] as const;

/** Whole days, first and last included, in Morocco. */
export type PromotionDays = { from: string; to: string };
export type PromotionForm = PromotionDays & { percent: number; products: string[] };
export type PromotionProblem = "products" | "too_many" | "percent" | "days" | "past" | "too_long" | "too_far";

export type PromotionState = "running" | "coming" | "ended";
export type PromotionProduct = { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null };
export type Promotion = PromotionDays & { id: string; percent: number; state: PromotionState; /** Ended by the shop before its last day. */ stopped: boolean; products: PromotionProduct[] };
/** `GET /api/my-shop/promotions`: running first, then coming, then the latest ended. `today` is Morocco's. */
export type ShopPromotions = { today: string; promotions: Promotion[] };
/** On a listing: the promotion it is in now, or the next one. */
export type ListingPromotion = PromotionDays & { percent: number; running: boolean };

export const moroccoDay = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: SALES_TIME_ZONE });

/** What buyers pay, to the nearest 10 centimes (what cash can pay). The view's own sum. */
export const promoPrice = (price: Centimes, percent: number): Centimes => Math.max(1, Math.round((price * (100 - percent)) / 1000) * 10);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** "2026-02-30" isn't a day. */
export const isDay = (value: unknown): value is string => typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(value)) && addDays(value, 0) === value;
/** From the first day to the last, both counted. */
export const promotionLength = ({ from, to }: PromotionDays) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

export const percentOk = (percent: number) => Number.isInteger(percent) && percent >= MIN_PROMO_PERCENT && percent <= MAX_PROMO_PERCENT;

export function daysProblem({ from, to }: PromotionDays, today: string): PromotionProblem | null {
  if (!isDay(from) || !isDay(to) || to < from) return "days";
  if (from < today) return "past";
  if (from > addDays(today, MAX_PROMO_AHEAD_DAYS)) return "too_far";
  return promotionLength({ from, to }) > MAX_PROMO_DAYS ? "too_long" : null;
}

/** What is wrong with a new promotion, if anything. */
export function promotionProblem(form: PromotionForm, today: string): PromotionProblem | null {
  if (form.products.length === 0) return "products";
  if (form.products.length > MAX_PROMO_PRODUCTS) return "too_many";
  if (!percentOk(form.percent)) return "percent";
  return daysProblem(form, today);
}

export const promotionState = ({ from, to, stopped }: PromotionDays & { stopped: boolean }, today: string): PromotionState =>
  stopped || to < today ? "ended" : from > today ? "coming" : "running";

/** Whether a listing can join one: on Neem already, not hidden, not refused, and in no other. */
export const canPromote = (listing: { state: string; promotion: ListingPromotion | null }) =>
  listing.promotion === null && !["in_review", "rejected", "hidden"].includes(listing.state);

/** A shop page's Deals row holds this many; the rest are found among its other products. */
export const MAX_SHOP_DEALS = 12;

/** A shop's products for its page: those on sale (the biggest discounts first), and the others, so none shows twice. */
export function splitDeals<T extends { price: number; compareAtPrice: number | null }>(products: readonly T[]): { deals: T[]; others: T[] } {
  const share = ({ price, compareAtPrice }: T) => (compareAtPrice !== null && compareAtPrice > price ? 1 - price / compareAtPrice : 0);
  const deals = products
    .filter((product) => share(product) > 0)
    .sort((a, b) => share(b) - share(a))
    .slice(0, MAX_SHOP_DEALS);
  return { deals, others: products.filter((product) => !deals.includes(product)) };
}
