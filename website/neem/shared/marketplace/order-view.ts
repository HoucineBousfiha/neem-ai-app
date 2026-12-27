// Copied from src/shared/marketplace/order-view.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Orders as the API answers them to their buyer (a member's list and order page, a guest's order
// link, the answer to a checkout). Types only, shared by the app and the website.

import type { CartView } from "./cart-view.ts";
import type { LocalizedText } from "./localized.ts";
import type { OrderStatus } from "./order-status.ts";
import type { ReturnReason, ReturnStatus } from "./returns.ts";

export type ReturnInfo = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  details: string | null;
  items: { orderItemId: string; quantity: number }[];
  shopNote: string | null;
  adminNote: string | null;
  requestedAt: string;
  answeredAt: string | null;
  disputedAt: string | null;
  resolvedAt: string | null;
  refundedAt: string | null;
};

/** The buyer's orders by where they stand, as the tabs of My orders and Profile's shortcuts. */
export const BUYER_ORDER_TABS = ["all", "placed", "active", "delivered", "closed"] as const;
export type BuyerOrderTab = (typeof BUYER_ORDER_TABS)[number];
export const buyerTabOf = (status: OrderStatus): BuyerOrderTab =>
  status === "placed" || status === "delivered" ? status : status === "confirmed" || status === "shipped" ? "active" : "closed";

export type OrderSummary = {
  /** How the app opens it again: the order number for a member, the token for a guest. */
  ref: string;
  number: string;
  status: OrderStatus;
  placedAt: string;
  total: number;
  itemCount: number;
  shop: { slug: string; name: string; logoPath: string | null };
  /** The first item's photo, or its category icon when it has none. */
  imagePath: string | null;
  icon: string | null;
};

export type OrderItem = {
  id: string;
  /** False when the product left the catalog (nothing to review). */
  reviewable: boolean;
  /** The buyer's review of this product, once written. */
  review: { rating: number; text: string | null } | null;
  name: string;
  brand: string;
  variant: string;
  imagePath: string | null;
  icon: string | null;
  productSlug: string | null;
  unitPrice: number;
  quantity: number;
};

export type OrderDetail = OrderSummary & {
  subtotal: number;
  deliveryFee: number;
  contactName: string;
  phone: string;
  city: LocalizedText;
  address: string;
  /** "buyer", "timeout" or "shop" (never the shop's own reason). */
  cancelReason: string | null;
  shop: OrderSummary["shop"] & { phone: string | null; whatsapp: string | null };
  items: OrderItem[];
  /** When each step happened (null: not yet). */
  times: { placed: string; confirmed: string | null; shipped: string | null; delivered: string | null; closed: string | null };
  canCancel: boolean;
  /** Delivered and still within the review window. */
  canReview: boolean;
  /** Neem stopped this person from writing reviews: said where the review would be asked. */
  reviewBlocked: boolean;
  /** The order comes from the shop's own team, who can't review it: said in the same place. */
  ownShop: boolean;
  /** The buyer's rating of the shop for this order, once reviewed. */
  shopRating: number | null;
  /** The order's return, once asked for (one per order). */
  return: ReturnInfo | null;
  /** Delivered, within the 7-day window, and no return asked for yet. */
  canReturn: boolean;
  /** When the return window closes (delivered orders). */
  returnUntil: string | null;
  /** The return can be taken to Neem (refused, or unanswered for 3 days). */
  canDispute: boolean;
};

export type PlacedOrder = {
  number: string;
  shop: { slug: string; name: string; phone: string | null; whatsapp: string | null };
  itemCount: number;
  total: number;
  /** A guest's private key to the order (the order link); null for signed-in buyers. */
  token: string | null;
};

export type CheckoutResult =
  | { status: "placed"; checkoutId: string; orders: PlacedOrder[]; grandTotal: number; phone: string }
  /** The cart can't be ordered as it is (stock, prices, delivery): the app shows it again. */
  | { status: "cart_changed"; cart: CartView }
  /** This buyer or number already has as many orders waiting for a shop's call as allowed. */
  | { status: "too_many_waiting" }
  /** An admin stopped this number from ordering. */
  | { status: "phone_blocked" }
  /** This request id was already used by someone else. */
  | { status: "conflict" };
