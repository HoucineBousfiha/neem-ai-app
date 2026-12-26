// Copied from src/shared/marketplace/seller-orders.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A shop's side of an order (PLAN.md 7.2, seller orders): which buttons it sees at each step, the
// reasons it can give for turning an order down, how its list is grouped, and how long it has to
// confirm. Pure: the app and the server share it; the server still checks every move (checkMove).

import { CONFIRMATION_TIMEOUT_MS, type OrderStatus } from "./order-status.ts";

/** The shop's list, in three tabs: to confirm, under way, finished. */
export const ORDER_TABS = ["new", "active", "done"] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

export const isOrderTab = (value: unknown): value is OrderTab => ORDER_TABS.includes(value as OrderTab);

export const tabOfStatus = (status: OrderStatus): OrderTab =>
  status === "placed" ? "new" : status === "confirmed" || status === "shipped" ? "active" : "done";

/** The statuses each tab lists, for the server's query. */
export const TAB_STATUSES: Record<OrderTab, readonly OrderStatus[]> = {
  new: ["placed"],
  active: ["confirmed", "shipped"],
  done: ["delivered", "cancelled", "rejected", "returned"],
};

/**
 * The shop's next step from where the order is: the main one (a filled button) and the way out (a
 * quieter one). A delivered order has none here: a return after delivery goes through a return
 * request, not a button.
 */
export type ShopActions = { primary: OrderStatus | null; secondary: OrderStatus | null };

export function shopActions(status: OrderStatus): ShopActions {
  switch (status) {
    case "placed":
      return { primary: "confirmed", secondary: "rejected" };
    case "confirmed":
      return { primary: "shipped", secondary: "cancelled" };
    case "shipped":
      return { primary: "delivered", secondary: "returned" };
    default:
      return { primary: null, secondary: null };
  }
}

/** The moves a shop can make with these buttons (the server refuses any other from a shop). */
export const isShopMove = (from: OrderStatus, to: OrderStatus) => {
  const actions = shopActions(from);
  return actions.primary === to || actions.secondary === to;
};

/** Why a shop turns down (placed) or cancels (confirmed) an order. "other" needs a note. */
export const SHOP_DECLINE_REASONS = ["out_of_stock", "unreachable", "no_delivery", "buyer_declined", "fake_order", "other"] as const;
export type ShopDeclineReason = (typeof SHOP_DECLINE_REASONS)[number];

export const isShopDeclineReason = (value: unknown): value is ShopDeclineReason => SHOP_DECLINE_REASONS.includes(value as ShopDeclineReason);

/** The moves that need a reason. */
export const needsReason = (to: OrderStatus) => to === "rejected" || to === "cancelled";

export const DECLINE_NOTE_MAX = 200;

export type DeclineCheck = { ok: true; reason: ShopDeclineReason | null; note: string | null } | { ok: false; problem: "reason" | "note" };

/** Checks a move's reason and note: required for a decline ("other" with a note), ignored otherwise. */
export function checkDecline(to: OrderStatus, reason: unknown, note: unknown): DeclineCheck {
  if (!needsReason(to)) return { ok: true, reason: null, note: null };
  if (!isShopDeclineReason(reason)) return { ok: false, problem: "reason" };
  const text = typeof note === "string" ? note.trim().replace(/\s+/g, " ") : "";
  if (text.length > DECLINE_NOTE_MAX) return { ok: false, problem: "note" };
  if (reason === "other" && text.length < 3) return { ok: false, problem: "note" };
  return { ok: true, reason, note: text.length > 0 ? text : null };
}

/** Until when a placed order can be confirmed before it's cancelled on its own (ISO). */
export const confirmBy = (placedAt: string | Date) => new Date(new Date(placedAt).getTime() + CONFIRMATION_TIMEOUT_MS).toISOString();

/** Whole hours left to confirm (0 once due; at least 1 while time remains). */
export function hoursToConfirm(placedAt: string | Date, now: Date) {
  const left = new Date(confirmBy(placedAt)).getTime() - now.getTime();
  return left <= 0 ? 0 : Math.max(1, Math.ceil(left / (60 * 60 * 1000)));
}
