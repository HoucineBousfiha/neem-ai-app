// Copied from src/shared/marketplace/order-status.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The order lifecycle (PLAN.md 7.2): who may move an order from one status to the next, and what
// each move does to the stock it reserved. Pure: the server applies it inside a transaction.

export const ORDER_STATUSES = ["placed", "confirmed", "shipped", "delivered", "cancelled", "rejected", "returned"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_ACTORS = ["buyer", "shop", "admin", "system"] as const;
export type OrderActor = (typeof ORDER_ACTORS)[number];

/** An order the shop hasn't confirmed within this time is cancelled and its stock released. */
export const CONFIRMATION_TIMEOUT_MS = 48 * 60 * 60 * 1000;

/**
 * What a move does to stock. reserve → nothing new (placing reserves); release → the reserved units
 * go back on sale; deduct → the reserved units leave stock for good; restock → units come back
 * after delivery (an accepted return).
 */
export type StockEffect = "none" | "release" | "deduct" | "restock";

type Transition = { from: OrderStatus; to: OrderStatus; actors: readonly OrderActor[]; stock: StockEffect };

const TRANSITIONS: readonly Transition[] = [
  // The shop calls the buyer, then confirms or rejects.
  { from: "placed", to: "confirmed", actors: ["shop", "admin"], stock: "none" },
  { from: "placed", to: "rejected", actors: ["shop", "admin"], stock: "release" },
  // The buyer may cancel until the order ships; the system cancels after the confirmation timeout.
  { from: "placed", to: "cancelled", actors: ["buyer", "admin", "system"], stock: "release" },
  { from: "confirmed", to: "cancelled", actors: ["buyer", "shop", "admin"], stock: "release" },
  { from: "confirmed", to: "shipped", actors: ["shop", "admin"], stock: "none" },
  // Cash collected at the door: the reserved units are sold.
  { from: "shipped", to: "delivered", actors: ["shop", "admin"], stock: "deduct" },
  // Refused at the door: the parcel comes back unopened.
  { from: "shipped", to: "returned", actors: ["shop", "admin"], stock: "release" },
  // An accepted return after delivery (return_requests decides it).
  { from: "delivered", to: "returned", actors: ["shop", "admin"], stock: "restock" },
];

export const FINAL_STATUSES: readonly OrderStatus[] = ["cancelled", "rejected", "returned"];

export const isOrderStatus = (value: unknown): value is OrderStatus => ORDER_STATUSES.includes(value as OrderStatus);

/** True while the order still holds reserved stock. */
export const holdsReservation = (status: OrderStatus) => status === "placed" || status === "confirmed" || status === "shipped";

/** The buyer can still cancel (before it ships). */
export const buyerCanCancel = (status: OrderStatus) => status === "placed" || status === "confirmed";

export type MoveCheck = { allowed: true; stock: StockEffect } | { allowed: false; reason: "same_status" | "not_allowed" | "wrong_actor" };

export function checkMove(from: OrderStatus, to: OrderStatus, actor: OrderActor): MoveCheck {
  if (from === to) return { allowed: false, reason: "same_status" };
  const transition = TRANSITIONS.find((candidate) => candidate.from === from && candidate.to === to);
  if (!transition) return { allowed: false, reason: "not_allowed" };
  if (!transition.actors.includes(actor)) return { allowed: false, reason: "wrong_actor" };
  return { allowed: true, stock: transition.stock };
}

/** The statuses an actor can move an order to from where it is (for the buttons a screen shows). */
export const nextStatuses = (from: OrderStatus, actor: OrderActor): OrderStatus[] =>
  TRANSITIONS.filter((transition) => transition.from === from && transition.actors.includes(actor)).map((transition) => transition.to);

/** The order waited too long for the shop's confirmation. */
export const confirmationExpired = (status: OrderStatus, placedAt: Date, now: Date) =>
  status === "placed" && now.getTime() - placedAt.getTime() >= CONFIRMATION_TIMEOUT_MS;

/** `orders.cancel_reason` when the system cancelled an order the shop never confirmed. */
export const TIMEOUT_REASON = "timeout";

/**
 * What the buyer is told about a move (a push and their inbox). Their own cancel isn't news to
 * them, and a parcel refused at the door (`returned`) is something they did themselves.
 */
export const BUYER_UPDATES = [
  "confirmed",
  "shipped",
  "delivered",
  "rejected",
  "cancelled",
  "timeout",
  // Their return (shared/marketplace/returns.ts): the shop's answer, the dispute's outcome, the refund.
  "return_accepted",
  "return_refused",
  "return_won",
  "return_lost",
  "return_refunded",
] as const;
export type BuyerUpdate = (typeof BUYER_UPDATES)[number];

export const isBuyerUpdate = (value: unknown): value is BuyerUpdate => BUYER_UPDATES.includes(value as BuyerUpdate);

export function buyerUpdateOf(status: OrderStatus, actor: OrderActor, cancelReason: string | null): BuyerUpdate | null {
  if (actor === "buyer") return null;
  if (status === "cancelled") return cancelReason === TIMEOUT_REASON ? "timeout" : "cancelled";
  if (status === "confirmed" || status === "shipped" || status === "delivered" || status === "rejected") return status;
  return null;
}

/** What the shop is told besides new orders: an order closed without them (so they don't send it), and returns. */
export const SHOP_UPDATES = [
  "buyer_cancelled",
  "admin_cancelled",
  "timeout",
  // A return on one of its orders: asked for, disputed, decided by an admin.
  "return_requested",
  "return_disputed",
  "return_buyer_won",
  "return_shop_won",
] as const;
export type ShopUpdate = (typeof SHOP_UPDATES)[number];

export const isShopUpdate = (value: unknown): value is ShopUpdate => SHOP_UPDATES.includes(value as ShopUpdate);

export function shopUpdateOf(status: OrderStatus, actor: OrderActor, cancelReason: string | null): ShopUpdate | null {
  if (status !== "cancelled") return null;
  if (actor === "buyer") return "buyer_cancelled";
  if (actor === "admin") return "admin_cancelled";
  if (actor === "system" && cancelReason === TIMEOUT_REASON) return "timeout";
  return null;
}
