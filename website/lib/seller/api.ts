// Calls from the seller area to the Expo API: the same routes the app's My shop uses
// (src/lib/server/routes/my-shop*), with the Clerk session token. Answers kept in step by hand.

import type { LocalizedText } from "@/neem/shared/marketplace/localized";
import type { OrderActor, OrderStatus } from "@/neem/shared/marketplace/order-status";
import type { ReturnReason, ReturnStatus } from "@/neem/shared/marketplace/returns";
import type { OrderTab, ShopActions, ShopDeclineReason } from "@/neem/shared/marketplace/seller-orders";

export { AdminApiError as ApiError, adminFetch as apiFetch, type GetToken } from "@/lib/admin-api";

export type ShopStatus = "draft" | "pending" | "approved" | "rejected" | "suspended";

/** `GET my-shop`: the account's shop, or null when it runs none. */
export type MyShopResponse = {
  shop: {
    slug: string;
    name: string;
    status: ShopStatus;
    reviewNote: string | null;
    verified: boolean;
    role: "owner" | "staff";
  } | null;
};

export type ShopOrderSummary = {
  number: string;
  status: OrderStatus;
  placedAt: string;
  total: number;
  itemCount: number;
  contactName: string;
  city: LocalizedText;
  imagePath: string | null;
  icon: string | null;
  confirmBy: string | null;
  returnStatus: ReturnStatus | null;
};

/** `GET my-shop/orders?tab=`. */
export type ShopOrdersResponse = { counts: Record<OrderTab, number>; orders: ShopOrderSummary[] };

export type ShopOrderItem = { id: string; name: string; brand: string; variant: string; imagePath: string | null; icon: string | null; unitPrice: number; quantity: number };

export type ShopReturn = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  details: string | null;
  items: { orderItemId: string; quantity: number }[];
  shopNote: string | null;
  adminNote: string | null;
  requestedAt: string;
  canAnswer: boolean;
  canRefund: boolean;
};

/** `GET my-shop/orders/:number`. */
export type ShopOrderDetail = ShopOrderSummary & {
  subtotal: number;
  deliveryFee: number;
  phone: string;
  address: string;
  note: string | null;
  cancelReason: string | null;
  items: ShopOrderItem[];
  events: { status: OrderStatus; actor: OrderActor; note: string | null; at: string }[];
  actions: ShopActions;
  return: ShopReturn | null;
};

/** `POST my-shop/orders/:number/status`. */
export type OrderMove = { to: OrderStatus; reason?: ShopDeclineReason; note?: string };

/** A JSON POST with the session token. */
export const postInit = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
