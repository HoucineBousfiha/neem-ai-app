// Calls from the admin area to the Expo API (EAS Hosting), the single backend for writes (PLAN.md
// 7.3). The Clerk session token goes with each call; the API checks the admins table every time.

export const API_URL = process.env.NEXT_PUBLIC_NEEM_API_URL ?? "https://neemai.expo.app";

export type GetToken = () => Promise<string | null>;

/** A non-2xx answer, with the route's `{ error }` code when it sent one, and the rest of its answer. */
export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    readonly body: Record<string, unknown> | null = null,
  ) {
    super(`Admin API answered ${status}${code ? ` (${code})` : ""}`);
  }
}

export async function adminFetch<T>(path: string, getToken: GetToken, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const response = await fetch(`${API_URL}/api/${path}`, {
    ...init,
    headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    cache: "no-store",
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ({ error?: string } & Record<string, unknown>) | null;
    throw new AdminApiError(response.status, body?.error ?? null, body);
  }
  return (await response.json()) as T;
}

// Answers of the routes in src/lib/server/routes/admin (kept in step by hand: the website doesn't
// import server code).
export type AdminMe = { admin: boolean };
export type AdminOverview = {
  queues: { shops: number; verifications: number; products: number; corrections: number; disputes: number };
  totals: { liveShops: number; publishedProducts: number; ordersLast7Days: number };
};

// Shops (routes/admin/shops*).
export type AdminShopTab = "pending" | "approved" | "suspended" | "rejected";
export type AdminShopActionKind = "warning" | "listings_hidden" | "listings_restored" | "suspended" | "reinstated";
export type AdminShop = {
  id: string;
  slug: string;
  name: string;
  status: "draft" | "pending" | "approved" | "rejected" | "suspended";
  city: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  bio: Partial<Record<"en" | "fr" | "ar", string>>;
  zones: { cityId: string; city: string; fee: number; freeOver: number | null; etaDays: number | null }[];
  owner: { name: string | null; email: string | null } | null;
  submittedAt: string | null;
  reviewNote: string | null;
  verified: boolean;
  listingsHidden: boolean;
  rating: { avgX100: number | null; count: number };
  liveOffers: number;
  orders: number;
  actions: { kind: AdminShopActionKind; reason: string; at: string }[];
};
export type AdminShopsResponse = { shops: AdminShop[] };
export type ShopActionName = "warn" | "hide_listings" | "restore_listings" | "suspend" | "reinstate";

// Verified badge requests (routes/admin/verifications*).
export type AdminVerification = {
  id: string;
  shop: { slug: string; name: string; status: string };
  submittedAt: string;
  documents: { kind: "ice" | "rc" | "auto_entrepreneur" | "id"; number: string | null; url: string }[];
};
export type AdminVerificationsResponse = { verifications: AdminVerification[] };

// Return disputes (routes/admin/returns*).
export type AdminDispute = {
  id: string;
  number: string;
  shop: { slug: string; name: string };
  reason: "damaged" | "wrong_item" | "not_as_described" | "changed_mind" | "other";
  details: string | null;
  shopNote: string | null;
  requestedAt: string;
  disputedAt: string | null;
  warnings: number;
  items: { name: string; brand: string; variant: string; quantity: number; unitPrice: number }[];
  total: number;
  deliveredAt: string | null;
};
export type AdminDisputesResponse = { disputes: AdminDispute[] };

// New products waiting for review (routes/admin/products*).
type Localized = Partial<Record<"en" | "fr" | "ar", string>>;
export type AdminProductSimulation = "proposed_yes" | "proposed_no" | "eligible" | "ineligible";
export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  brand: { name: string; isNew: boolean };
  category: string;
  description: Localized;
  ingredients: { inci: string[]; source: "label" | "brand" | "seller" | "admin" } | null;
  images: { url: string; full: string }[];
  simulation: AdminProductSimulation;
  variants: { label: string; price: number; compareAtPrice: number | null; stock: number }[];
  shop: { name: string; slug: string } | null;
  offerNote: Localized;
  createdAt: string;
  similar: { slug: string; name: string; brand: string; similarity: number }[];
};
export type AdminProductsResponse = { products: AdminProduct[] };

// Orders, read-only (routes/admin/orders).
export type AdminOrderTab = "open" | "delivered" | "closed" | "all";
export type AdminOrderStatus = "placed" | "confirmed" | "shipped" | "delivered" | "cancelled" | "rejected" | "returned";
export type AdminOrder = {
  id: string;
  number: string;
  status: AdminOrderStatus;
  shop: { slug: string; name: string };
  buyer: { name: string; phone: string; member: boolean };
  city: string;
  address: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  cancelReason: string | null;
  placedAt: string;
  items: { name: string; brand: string; variant: string; quantity: number; unitPrice: number }[];
  events: { status: AdminOrderStatus; actor: "buyer" | "shop" | "admin" | "system"; note: string | null; at: string }[];
  return: { status: string; reason: string } | null;
};
export type AdminOrdersResponse = { orders: AdminOrder[]; next: string | null };

// Reviews (routes/admin/reviews*).
export type AdminReviewTab = "visible" | "hidden";
export type AdminReview = {
  id: string;
  status: AdminReviewTab;
  productRating: number;
  shopRating: number;
  text: string | null;
  locale: string;
  reviewer: string;
  product: { slug: string; name: string; brand: string };
  shop: { slug: string; name: string };
  orderNumber: string;
  createdAt: string;
  hiddenReason: string | null;
};
export type AdminReviewsResponse = { reviews: AdminReview[] };

// Catalog (routes/admin/catalog*).
export type AdminCatalogTab = "published" | "hidden";
export type AdminIngredientSource = "label" | "brand" | "seller" | "admin";
export type AdminCatalogProduct = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  categoryId: string;
  category: string;
  description: Localized;
  ingredients: { inci: string[]; source: AdminIngredientSource } | null;
  simulation: AdminProductSimulation;
  status: AdminCatalogTab;
  image: string | null;
  variants: string[];
  liveOffers: number;
  orders: number;
  reviewNote: string | null;
  updatedAt: string;
};
export type AdminCatalogResponse = { products: AdminCatalogProduct[]; categories: { id: string; name: string }[] };

// Users, read-only (routes/admin/users).
export type AdminUserTab = "all" | "sellers" | "plus";
export type AdminUser = {
  id: string;
  name: string | null;
  email: string | null;
  locale: string | null;
  joinedAt: string;
  deletedAt: string | null;
  admin: boolean;
  plus: { active: boolean; period: string | null; expiresAt: string | null; store: string | null } | null;
  freeSimulation: { credit: "pending" | "granted" | "ineligible"; completedAt: string | null };
  scans: number;
  simulations: number;
  orders: { count: number; spent: number; lastAt: string | null; returns: number };
  shop: { slug: string; name: string; status: string; role: "owner" | "staff" } | null;
};
export type AdminUsersResponse = { users: AdminUser[] };

// Shops' suggested corrections (routes/admin/corrections*).
export type AdminCorrection = {
  id: string;
  product: { id: string; slug: string; name: string; brand: string; image: string | null; status: string };
  shop: { slug: string; name: string };
  sentAt: string;
  fields: ("name" | "category" | "description" | "ingredients" | "other")[];
  note: string | null;
  changes: {
    name?: { now: string; proposed: string };
    category?: { now: string; proposed: string };
    description?: { locale: string; now: string | null; proposed: string };
    ingredients?: { now: string[]; proposed: string[] };
  };
};
export type AdminCorrectionsResponse = { corrections: AdminCorrection[] };

/** POST JSON to an admin route. */
export const adminPost = <T = { ok: true; repeat: boolean }>(path: string, getToken: GetToken, body: unknown) =>
  adminFetch<T>(path, getToken, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Centimes in the marketplace's format, from the app's shared code. */
export { formatMad } from "@/neem/shared/marketplace/money";

/** "24 Dec 2026, 20:50". */
export const formatWhen = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
