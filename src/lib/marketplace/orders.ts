import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import type { Href } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import { readPreferences } from "@/lib/preferences";
import type { GuestOrdersResponse } from "@/lib/server/routes/marketplace/orders";
import type { GuestOrderResponse } from "@/lib/server/routes/marketplace/orders/[token]";
import type { OrdersResponse } from "@/lib/server/routes/orders";
import type { MarketLocale, OrderStatus, ReturnReason } from "@/shared/marketplace";

import { refreshCatalog, useCatalog } from "./catalog";

export type OrderSummary = OrdersResponse["orders"][number];
export type OrderDetail = GuestOrderResponse;

// A buyer's orders (PLAN.md 7.2): a member's from their account, plus those this device placed as a
// guest (their private tokens are kept on the device). An order opens by its number for a member,
// by its token for a guest.

/** "23 Dec 2026", in the app's language (Western digits in Arabic, as everywhere in the app). */
export const formatOrderDate = (iso: string, locale: MarketLocale) =>
  new Date(iso).toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : locale, { day: "numeric", month: "short", year: "numeric" });

const ORDER_NUMBER = /^NM-[2-9A-HJ-NP-Z]{6}$/;

export const orderHref = (ref: string) => ({ pathname: "/orders/[ref]", params: { ref } }) as unknown as Href;

/** The buyer's orders by where they stand, as the tabs of My orders and Profile's shortcuts. */
export const BUYER_ORDER_TABS = ["all", "placed", "active", "delivered", "closed"] as const;
export type BuyerOrderTab = (typeof BUYER_ORDER_TABS)[number];
export const buyerTabOf = (status: OrderStatus): BuyerOrderTab =>
  status === "placed" || status === "delivered" ? status : status === "confirmed" || status === "shipped" ? "active" : "closed";
export const ordersHref = (tab: BuyerOrderTab) => ({ pathname: "/orders", params: { tab } }) as unknown as Href;

const orderPath = (ref: string): `/api/${string}` => (ORDER_NUMBER.test(ref) ? `/api/orders/${ref}` : `/api/marketplace/orders/${ref}`);

/** The tokens of the orders this device placed as a guest. */
const deviceTokens = () => (readPreferences().guestOrders ?? []).map((order) => order.token);

// Cancels sent from this session: the screens show them at once (rule 6), before the server answers.
// A new set on every change, so memoized renders (React Compiler) see it change.
let cancelled: ReadonlySet<string> = new Set<string>();
const listeners = new Set<() => void>();
const setCancelled = (ref: string, on: boolean) => {
  const next = new Set(cancelled);
  if (on) next.add(ref);
  else next.delete(ref);
  cancelled = next;
  listeners.forEach((listener) => listener());
};
function useCancelled() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => cancelled,
  );
}

const withCancels = <T extends { ref: string; status: OrderStatus }>(order: T, cancels: ReadonlySet<string>): T =>
  cancels.has(order.ref) && order.status !== "cancelled" ? { ...order, status: "cancelled" } : order;

export type OrdersState = { status: "loading" } | { status: "error"; retry: () => void } | { status: "ready"; orders: OrderSummary[] };

let lastOrders: OrderSummary[] | null = null;

/** The buyer's orders, newest first (kept for the session, read again each time the list opens). */
export function useOrders() {
  const api = useApi();
  const { isSignedIn } = useAuth();
  const cancels = useCancelled();
  const [orders, setOrders] = useState<OrderSummary[] | null>(lastOrders);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const fetchOrders = useCallback(async () => {
    const tokens = deviceTokens();
    const [member, guest] = await Promise.all([
      isSignedIn ? api("/api/orders").then(async (response) => ((await response.json()) as OrdersResponse).orders) : Promise.resolve([]),
      tokens.length > 0
        ? api("/api/marketplace/orders", { method: "POST", json: { tokens } }).then(async (response) => ((await response.json()) as GuestOrdersResponse).orders)
        : Promise.resolve([]),
    ]);
    const byNumber = new Map<string, OrderSummary>();
    for (const order of [...member, ...guest]) if (!byNumber.has(order.number)) byNumber.set(order.number, order);
    const all = [...byNumber.values()].sort((a, b) => b.placedAt.localeCompare(a.placedAt));
    lastOrders = all;
    return all;
  }, [api, isSignedIn]);

  useEffect(() => {
    let cancelled = false;
    fetchOrders()
      .then((all) => {
        if (cancelled) return;
        setOrders(all);
        setFailed(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.warn("Loading orders failed:", err);
        setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchOrders, attempt]);

  /** Pull to refresh: resolves once the fresh list shows. */
  const refresh = useCallback(async () => {
    setOrders(await fetchOrders());
    setFailed(false);
  }, [fetchOrders]);

  let state: OrdersState;
  if (orders) state = { status: "ready", orders: orders.map((order) => withCancels(order, cancels)) };
  else if (failed) state = { status: "error", retry: () => setAttempt((n) => n + 1) };
  else state = { status: "loading" };
  return { state, refresh };
}

/** What the buyer sends for an order's review: the shop's rating and each product's. */
export type OrderReview = { shopRating: number; items: { id: string; rating: number; text: string | null }[] };

// Reviews sent from this session and not yet saved: the order shows them at once (rule 6).
let pendingReviews: ReadonlyMap<string, OrderReview> = new Map();
const reviewListeners = new Set<() => void>();
const setPendingReview = (ref: string, review: OrderReview | null) => {
  const next = new Map(pendingReviews);
  if (review) next.set(ref, review);
  else next.delete(ref);
  pendingReviews = next;
  reviewListeners.forEach((listener) => listener());
};
function usePendingReviews() {
  return useSyncExternalStore(
    (listener) => {
      reviewListeners.add(listener);
      return () => {
        reviewListeners.delete(listener);
      };
    },
    () => pendingReviews,
  );
}

const withReview = (order: OrderDetail, review: OrderReview | undefined): OrderDetail =>
  review
    ? {
        ...order,
        shopRating: review.shopRating,
        items: order.items.map((item) => {
          const sent = review.items.find((candidate) => candidate.id === item.id);
          return sent ? { ...item, review: { rating: sent.rating, text: sent.text } } : item;
        }),
      }
    : order;

/** What the buyer sends to ask for a return (shared checkReturnRequest). */
export type ReturnRequestInput = { items: { orderItemId: string; quantity: number }[]; reason: ReturnReason; details: string | null };

// Returns asked for or disputed from this session and not yet saved: the order shows them at once (rule 6).
type PendingReturn = { kind: "request"; input: ReturnRequestInput; at: string } | { kind: "dispute"; at: string };
let pendingReturns: ReadonlyMap<string, PendingReturn> = new Map();
const returnListeners = new Set<() => void>();
const setPendingReturn = (ref: string, pending: PendingReturn | null) => {
  const next = new Map(pendingReturns);
  if (pending) next.set(ref, pending);
  else next.delete(ref);
  pendingReturns = next;
  returnListeners.forEach((listener) => listener());
};
function usePendingReturns() {
  return useSyncExternalStore(
    (listener) => {
      returnListeners.add(listener);
      return () => {
        returnListeners.delete(listener);
      };
    },
    () => pendingReturns,
  );
}

const withReturn = (order: OrderDetail, pending: PendingReturn | undefined): OrderDetail => {
  if (!pending) return order;
  if (pending.kind === "request") {
    if (order.return) return order;
    return {
      ...order,
      canReturn: false,
      canDispute: false,
      return: {
        id: "pending",
        status: "requested",
        ...pending.input,
        shopNote: null,
        adminNote: null,
        requestedAt: pending.at,
        answeredAt: null,
        disputedAt: null,
        resolvedAt: null,
        refundedAt: null,
      },
    };
  }
  return order.return ? { ...order, canDispute: false, return: { ...order.return, status: "disputed", disputedAt: pending.at } } : order;
};

/** One order, by number (a member's) or token (a guest's). */
export function useOrder(ref: string | undefined) {
  const cancels = useCancelled();
  const reviews = usePendingReviews();
  const returns = usePendingReturns();
  const { state, refresh } = useCatalog<OrderDetail>(ref ? orderPath(ref) : null);
  if (state.status !== "ready") return { state, refresh };
  const order = withReturn(withReview(withCancels(state.data, cancels), reviews.get(state.data.ref)), returns.get(state.data.ref));
  return { state: { status: "ready" as const, data: cancels.has(order.ref) ? { ...order, canCancel: false } : order }, refresh };
}

/**
 * Saves an order's review: the order shows it at once and the request goes in the background,
 * tried twice. Once saved, the order and its products' reviews are read again. `onFailed` runs if
 * it still fails (`closed`: the order can't be reviewed any more); the order shows as it was.
 */
export function saveReviewSoon(
  api: ReturnType<typeof useApi>,
  order: OrderDetail,
  review: OrderReview,
  locale: MarketLocale,
  onFailed: (closed: boolean) => void,
) {
  setPendingReview(order.ref, review);
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(`${orderPath(order.ref)}/review` as `/api/${string}`, { method: "PUT", json: { ...review, locale } });
        const products = order.items.flatMap((item) => (item.productSlug ? [`/api/marketplace/products/${item.productSlug}/reviews` as const] : []));
        await refreshCatalog(api, [orderPath(order.ref), ...products]);
        setPendingReview(order.ref, null);
        return;
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status === 409 || status === 400 || delay > 0) {
          if (status !== 409 && status !== undefined) Sentry.captureException(err, { tags: { area: "order-review" } });
          setPendingReview(order.ref, null);
          onFailed(status === 409);
          return;
        }
      }
    }
  })();
}

/**
 * Cancels an order: it shows as cancelled at once and the request goes in the background, tried
 * twice. `onFailed` runs if it still fails (the order shows as it was again).
 */
export function cancelOrderSoon(api: ReturnType<typeof useApi>, ref: string, onFailed: (tooLate: boolean) => void) {
  setCancelled(ref, true);
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(`${orderPath(ref)}/cancel` as `/api/${string}`, { method: "POST" });
        return;
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status === 409 || delay > 0) {
          if (status !== 409 && status !== undefined) Sentry.captureException(err, { tags: { area: "order-cancel" } });
          setCancelled(ref, false);
          onFailed(status === 409);
          return;
        }
      }
    }
  })();
}

/** Sends a return move in the background, tried twice; the order shows it meanwhile. */
function sendReturnSoon(api: ReturnType<typeof useApi>, ref: string, pending: PendingReturn, path: string, json: unknown, onFailed: (refused: boolean) => void) {
  setPendingReturn(ref, pending);
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(path as `/api/${string}`, { method: "POST", ...(json === undefined ? {} : { json }) });
        await refreshCatalog(api, [orderPath(ref)]);
        setPendingReturn(ref, null);
        return;
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status === 409 || status === 400 || delay > 0) {
          if (status !== 409 && status !== undefined) Sentry.captureException(err, { tags: { area: "order-return" } });
          setPendingReturn(ref, null);
          onFailed(status === 409);
          return;
        }
      }
    }
  })();
}

/**
 * Asks for a return of a delivered order: the order shows it at once, the request goes in the
 * background. `onFailed(closed)`: it didn't go through (`closed`: the 7-day window ended meanwhile).
 */
export const requestReturnSoon = (api: ReturnType<typeof useApi>, order: OrderDetail, input: ReturnRequestInput, onFailed: (closed: boolean) => void) =>
  sendReturnSoon(api, order.ref, { kind: "request", input, at: new Date().toISOString() }, `${orderPath(order.ref)}/return`, input, onFailed);

/** Takes the order's return to Neem (refused, or unanswered for 3 days); shows at once. */
export const disputeReturnSoon = (api: ReturnType<typeof useApi>, order: OrderDetail, onFailed: (notAllowed: boolean) => void) =>
  sendReturnSoon(api, order.ref, { kind: "dispute", at: new Date().toISOString() }, `${orderPath(order.ref)}/return/dispute`, undefined, onFailed);

export const returnOrderHref = (ref: string) => ({ pathname: "/orders/return", params: { ref } }) as unknown as Href;
