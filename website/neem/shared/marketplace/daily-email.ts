// Copied from src/shared/marketplace/daily-email.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The morning email to a shop's team (PLAN.md 7.14): what waits for the shop, and whether that is
// worth an email. Pure.

import { CONFIRMATION_TIMEOUT_MS } from "./order-status.ts";

export type ShopTodo = {
  /** Orders to call about and confirm. */
  confirm: number;
  /** When the oldest of them was placed (ISO). */
  oldestOrderAt: string | null;
  /** Confirmed orders, not sent yet. */
  ship: number;
  /** Returns to answer or to refund. */
  returns: number;
  /** Conversations with something nobody of the shop has read. */
  messages: number;
  /** Products on sale with nothing left to sell. */
  soldOut: number;
};

/** The rows of the email, the most pressing first, and the seller page each opens. */
export const TODO_ROWS = [
  ["confirm", "/seller/orders"],
  ["ship", "/seller/orders"],
  ["returns", "/seller/orders"],
  ["messages", "/seller/messages"],
  ["soldOut", "/seller/products"],
] as const;
export type TodoRow = (typeof TODO_ROWS)[number][0];

const MONDAY = 1;

/** `day` is a Moroccan day, "2026-12-28". Someone waiting is worth an email any day; sold-out products alone, only on Mondays. */
export function worthAnEmail(todo: ShopTodo, day: string) {
  if (todo.confirm + todo.ship + todo.returns + todo.messages > 0) return true;
  return todo.soldOut > 0 && new Date(`${day}T12:00:00Z`).getUTCDay() === MONDAY;
}

/** When the oldest order is cancelled by itself; null when none waits, or its time has just passed. */
export function firstDeadline(todo: ShopTodo, now: Date) {
  if (todo.confirm === 0 || !todo.oldestOrderAt) return null;
  const at = new Date(new Date(todo.oldestOrderAt).getTime() + CONFIRMATION_TIMEOUT_MS);
  return at > now ? at : null;
}
