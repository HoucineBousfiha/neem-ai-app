// Calls from the seller area to the Expo API: the same routes the app's My shop uses
// (src/lib/server/routes/my-shop*), with the Clerk session token. Answers kept in step by hand.

import type { DeliveryZone } from "@/neem/shared/marketplace/delivery";
import type { ListingState } from "@/neem/shared/marketplace/listing";
import type { LocalizedText } from "@/neem/shared/marketplace/localized";
import type { OrderActor, OrderStatus } from "@/neem/shared/marketplace/order-status";
import type { ListingPromotion } from "@/neem/shared/marketplace/promotions";
import type { ReturnReason, ReturnStatus } from "@/neem/shared/marketplace/returns";
import type { OrderTab, ShopActions, ShopDeclineReason } from "@/neem/shared/marketplace/seller-orders";

export { AdminApiError as ApiError, adminFetch as apiFetch, type GetToken } from "@/lib/admin-api";

export type ShopStatus = "draft" | "pending" | "approved" | "rejected" | "suspended";

export type VerificationState = "none" | "pending" | "approved" | "rejected";

/** The account's shop, as its team sees it. */
export type MyShop = {
  slug: string;
  name: string;
  cityId: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  bio: LocalizedText;
  status: ShopStatus;
  /** Why Neem turned the shop down. */
  reviewNote: string | null;
  verified: boolean;
  /** The badge request (staff always get "none"). */
  verification: { state: VerificationState; note: string | null; submittedAt: string | null };
  returnPolicyAccepted: boolean;
  submittedAt: string | null;
  zones: DeliveryZone[];
  role: "owner" | "staff";
  /** Whether this member gets the morning email; null while Neem sends none (the setting isn't shown). */
  dailyEmail: boolean | null;
};

/** `GET my-shop`, and the answer of `PUT my-shop`: null when the account runs none. */
export type MyShopResponse = { shop: MyShop | null };

/** One of the shop's listings (`GET my-shop/products`). */
export type MyListing = {
  slug: string;
  name: string;
  brand: string;
  imagePath: string | null;
  icon: string | null;
  state: ListingState;
  fromPrice: number | null;
  /** What it can still sell: its stock minus what open orders hold. */
  available: number;
  sizes: number;
  reviewNote: string | null;
  /** The promotion it is in, or the next one. `fromPrice` is without it. */
  promotion: ListingPromotion | null;
};
export type MyProductsResponse = { shopStatus: ShopStatus; listings: MyListing[] };

/** `GET my-shop/catalog?q=`. */
export type CatalogMatches = {
  products: { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null; sizes: string[]; listed: boolean; inReview: boolean }[];
  brands: { id: string; name: string }[];
};

/** `GET my-shop/products/:slug`: a product the shop can sell, with its offer (null before it sells it). */
export type OfferDraft = {
  product: { slug: string; name: string; brand: string; imagePath: string | null; icon: string | null; status: "pending_review" | "published" | "rejected" | "hidden"; variants: { id: string; label: string }[] };
  offer: {
    status: "live" | "paused" | "hidden";
    note: LocalizedText;
    variants: { variantId: string; price: number; compareAtPrice: number | null; stock: number; reserved: number; active: boolean }[];
    promotion: ListingPromotion | null;
  } | null;
  shopStatus: ShopStatus;
  correctionOpen: boolean;
};

/** `GET my-shop/products/:slug/correction`. */
export type CorrectionDraft = {
  product: { slug: string; name: string; brand: string; categoryId: string; description: LocalizedText; ingredients: string[] };
  open: { sentAt: string } | null;
};

/** `GET my-shop/team` (the owner's). */
export type Team = {
  members: { userId: string; name: string | null; role: "owner" | "staff"; joinedAt: string; you: boolean }[];
  invites: { id: string; createdAt: string; expiresAt: string }[];
  maxTeam: number;
};
export type CreateInviteResponse = { token: string; invite: Team["invites"][number] };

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
  callFirst: boolean;
  items: ShopOrderItem[];
  events: { status: OrderStatus; actor: OrderActor; note: string | null; at: string }[];
  actions: ShopActions;
  return: ShopReturn | null;
};

/** `POST my-shop/orders/:number/status`. */
export type OrderMove = { to: OrderStatus; reason?: ShopDeclineReason; note?: string };

/** A JSON body to send (POST unless said otherwise). */
export const postInit = (body: unknown, method: "POST" | "PUT" = "POST"): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
