// Copied from src/shared/marketplace/returns.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Neem's marketplace-wide return policy (PLAN.md 7.2, assumption 7.7.1): a return can be asked for
// within 7 days of delivery; the shop answers, a refused return can be escalated to a dispute that
// an admin decides, and a buyer who wins is refunded by the shop. Pure.

import type { BuyerUpdate, ShopUpdate } from "./order-status.ts";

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

/** Why the buyer sends it back. "other" needs details. */
export const RETURN_REASONS = ["damaged", "wrong_item", "not_as_described", "changed_mind", "other"] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export const isReturnReason = (value: unknown): value is ReturnReason => RETURN_REASONS.includes(value as ReturnReason);

export const RETURN_DETAILS_MAX = 500;
/** The shop's note on a refusal, the admin's on a decision. */
export const RETURN_NOTE_MAX = 300;

/** A return still being handled: the order stays open past its return window while one is. */
export const OPEN_RETURN_STATUSES: readonly ReturnStatus[] = ["requested", "accepted", "disputed", "resolved_buyer"];
export const returnOpen = (status: ReturnStatus) => OPEN_RETURN_STATUSES.includes(status);

/** A return waiting for the shop (an answer, or the refund it owes): its order is back under "active". */
export const RETURN_NEEDS_SHOP: readonly ReturnStatus[] = ["requested", "accepted", "resolved_buyer"];

export type ReturnInput = { items: { orderItemId: string; quantity: number }[]; reason: ReturnReason; details: string | null };

export type ReturnCheck = { ok: true; request: ReturnInput } | { ok: false; problem: "items" | "reason" | "details" };

const oneLine = (value: unknown) => (typeof value === "string" ? value.trim().replace(/[ \t]+/g, " ") : "");

/**
 * Checks a return request against the order's lines (`lines`: id and quantity bought): at least one
 * line, each at most once and no more than was bought; a reason; details up to RETURN_DETAILS_MAX
 * (needed, at least 3 characters, for "other").
 */
export function checkReturnRequest(body: unknown, lines: readonly { id: string; quantity: number }[]): ReturnCheck {
  const value = (body ?? {}) as { items?: unknown; reason?: unknown; details?: unknown };
  const sent = Array.isArray(value.items) ? (value.items as { orderItemId?: unknown; quantity?: unknown }[]) : [];
  const items: ReturnInput["items"] = [];
  for (const item of sent) {
    const line = lines.find((candidate) => candidate.id === item?.orderItemId);
    const quantity = item?.quantity;
    if (!line || !Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > line.quantity) return { ok: false, problem: "items" };
    if (items.some((chosen) => chosen.orderItemId === line.id)) return { ok: false, problem: "items" };
    items.push({ orderItemId: line.id, quantity: quantity as number });
  }
  if (items.length === 0) return { ok: false, problem: "items" };
  if (!isReturnReason(value.reason)) return { ok: false, problem: "reason" };
  if (value.details !== undefined && value.details !== null && typeof value.details !== "string") return { ok: false, problem: "details" };
  const details = typeof value.details === "string" ? value.details.trim() : "";
  if (details.length > RETURN_DETAILS_MAX) return { ok: false, problem: "details" };
  if (value.reason === "other" && details.length < 3) return { ok: false, problem: "details" };
  return { ok: true, request: { items, reason: value.reason, details: details || null } };
}

/** A note (the shop's refusal, the admin's decision): one line, up to RETURN_NOTE_MAX; `required` needs 3+ characters. */
export function checkReturnNote(note: unknown, required: boolean): { ok: true; note: string | null } | { ok: false } {
  if (note !== undefined && note !== null && typeof note !== "string") return { ok: false };
  const text = oneLine(note);
  if (text.length > RETURN_NOTE_MAX || (required && text.length < 3)) return { ok: false };
  return { ok: true, note: text || null };
}

export type ReturnActor = "buyer" | "shop" | "admin";

/**
 * Who moves a return where: the shop accepts or refuses a request; the buyer disputes (see
 * canOpenDispute for when); an admin decides a dispute; the shop records the refund it owes.
 */
const RETURN_MOVES: { from: readonly ReturnStatus[]; to: ReturnStatus; actor: ReturnActor }[] = [
  { from: ["requested"], to: "accepted", actor: "shop" },
  { from: ["requested"], to: "refused", actor: "shop" },
  { from: ["requested", "refused"], to: "disputed", actor: "buyer" },
  { from: ["disputed"], to: "resolved_buyer", actor: "admin" },
  { from: ["disputed"], to: "resolved_shop", actor: "admin" },
  { from: ["accepted", "resolved_buyer"], to: "refunded", actor: "shop" },
];

export const canMoveReturn = (from: ReturnStatus, to: ReturnStatus, actor: ReturnActor) =>
  RETURN_MOVES.some((move) => move.to === to && move.actor === actor && move.from.includes(from));

/** Every line sent back in full: the whole order becomes `returned` once refunded. */
export const wholeOrderReturned = (lines: readonly { id: string; quantity: number }[], items: readonly { orderItemId: string; quantity: number }[]) =>
  lines.every((line) => items.some((item) => item.orderItemId === line.id && item.quantity >= line.quantity));

/** Who hears about a return reaching `status`: the buyer (a member) and the shop's members. */
export function returnUpdatesOf(status: ReturnStatus): { buyer: BuyerUpdate | null; shop: ShopUpdate | null } {
  switch (status) {
    case "requested":
      return { buyer: null, shop: "return_requested" };
    case "disputed":
      return { buyer: null, shop: "return_disputed" };
    case "accepted":
      return { buyer: "return_accepted", shop: null };
    case "refused":
      return { buyer: "return_refused", shop: null };
    case "resolved_buyer":
      return { buyer: "return_won", shop: "return_buyer_won" };
    case "resolved_shop":
      return { buyer: "return_lost", shop: "return_shop_won" };
    case "refunded":
      return { buyer: "return_refunded", shop: null };
  }
}
