// Copied from src/shared/marketplace/reviews.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Reviews (PLAN.md 7.2): only from delivered orders, so every review is a verified purchase. The
// buyer rates each product they received and the shop once per order; a shop's rating is the
// average over its reviewed orders. Pure.

import type { OrderStatus } from "./order-status.ts";

/** How long after delivery a buyer can write (or change) their review. */
export const REVIEW_WINDOW_DAYS = 90;
const REVIEW_WINDOW_MS = REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export const REVIEW_TEXT_MAX = 1000;

export const isRating = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;

export const canReview = (status: OrderStatus, deliveredAt: Date | null, now: Date) =>
  status === "delivered" && deliveredAt !== null && now.getTime() - deliveredAt.getTime() < REVIEW_WINDOW_MS;

export type ReviewInput = { shopRating: number; items: { id: string; rating: number; text: string | null }[] };

export type ReviewCheck = { ok: true; review: ReviewInput } | { ok: false; problem: "shop_rating" | "item_rating" | "text" };

/**
 * Checks a review of an order: a shop rating and a rating for every item that can be reviewed
 * (`itemIds`), each with optional text (trimmed, empty → none). Unknown items are ignored.
 */
export function checkReview(body: unknown, itemIds: readonly string[]): ReviewCheck {
  const value = (body ?? {}) as { shopRating?: unknown; items?: unknown };
  if (!isRating(value.shopRating)) return { ok: false, problem: "shop_rating" };
  const sent = Array.isArray(value.items) ? (value.items as { id?: unknown; rating?: unknown; text?: unknown }[]) : [];
  const items: ReviewInput["items"] = [];
  for (const id of itemIds) {
    const item = sent.find((candidate) => candidate?.id === id);
    if (!item || !isRating(item.rating)) return { ok: false, problem: "item_rating" };
    if (item.text !== undefined && item.text !== null && typeof item.text !== "string") return { ok: false, problem: "text" };
    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (text.length > REVIEW_TEXT_MAX) return { ok: false, problem: "text" };
    items.push({ id, rating: item.rating, text: text || null });
  }
  return { ok: true, review: { shopRating: value.shopRating, items } };
}

/** How a reviewer is shown: first name and last initial ("Salma T."), from the order's contact name. */
export function reviewerName(contactName: string) {
  const parts = contactName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0]!;
  const last = parts.length > 1 ? parts[parts.length - 1]! : "";
  return last ? `${first} ${Array.from(last)[0]!.toLocaleUpperCase()}.` : first;
}

/** A rating ×100 (as stored) shown to one decimal: 467 → "4.7". */
export const formatRating = (ratingX100: number) => (Math.round(ratingX100 / 10) / 10).toFixed(1);

/** Stars to fill for a rating ×100, to the nearest half: 467 → 4.5. */
export const starsOf = (ratingX100: number) => Math.round(ratingX100 / 50) / 2;
