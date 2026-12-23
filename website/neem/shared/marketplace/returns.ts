// Copied from src/shared/marketplace/returns.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Neem's marketplace-wide return policy (PLAN.md 7.2, assumption 7.7.1): a return can be asked for
// within 7 days of delivery; the shop answers, a refused return can be escalated to a dispute that
// an admin decides, and a buyer who wins is refunded by the shop. Pure.

export const RETURN_WINDOW_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
export const RETURN_WINDOW_MS = RETURN_WINDOW_DAYS * DAY_MS;

/** A shop that hasn't answered a return request within this time lets the buyer open a dispute. */
export const SHOP_ANSWER_MS = 3 * DAY_MS;

export const RETURN_STATUSES = ["requested", "accepted", "refused", "disputed", "resolved_buyer", "resolved_shop", "refunded"] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

/** When the window to ask for a return closes. */
export const returnDeadline = (deliveredAt: Date) => new Date(deliveredAt.getTime() + RETURN_WINDOW_MS);

export const canRequestReturn = (deliveredAt: Date | null, now: Date) =>
  deliveredAt !== null && now.getTime() < deliveredAt.getTime() + RETURN_WINDOW_MS;

/**
 * The buyer can escalate a refused return, or one the shop left unanswered past SHOP_ANSWER_MS.
 */
export function canOpenDispute(status: ReturnStatus, requestedAt: Date, now: Date) {
  if (status === "refused") return true;
  return status === "requested" && now.getTime() - requestedAt.getTime() >= SHOP_ANSWER_MS;
}

/** The shop owes the buyer a refund (or replacement) and hasn't recorded it yet. */
export const refundOwed = (status: ReturnStatus) => status === "accepted" || status === "resolved_buyer";
