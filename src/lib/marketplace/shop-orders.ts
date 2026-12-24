import * as Sentry from "@sentry/react-native";
import type { Href } from "expo-router";
import { useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { ApiError, type useApi } from "@/lib/api";
import type { ShopOrdersResponse } from "@/lib/server/routes/my-shop/orders";
import type { ShopOrderResponse } from "@/lib/server/routes/my-shop/orders/[number]";
import { type OrderStatus, type OrderTab, ORDER_TABS, type ReturnStatus, shopActions, type ShopDeclineReason, tabOfStatus } from "@/shared/marketplace";

import { refreshCatalog, useCatalog } from "./catalog";

// A shop's orders (PLAN.md 7.2, seller orders). Moves show at once (rule 6): the order takes its new
// status on every screen while the request runs in the background, tried twice; an alert says how
// it went, and a failed move puts the order back with Retry.

export type ShopOrderSummary = ShopOrdersResponse["orders"][number];
export type ShopOrderDetail = ShopOrderResponse;

export const shopOrderHref = (number: string) => ({ pathname: "/my-shop/orders/[number]", params: { number } }) as unknown as Href;

const listPath = (tab: OrderTab): `/api/${string}` => `/api/my-shop/orders?tab=${tab}`;
const detailPath = (number: string): `/api/${string}` => `/api/my-shop/orders/${number}`;

// Moves sent from this session, by order number, until the server has them. A new map on each
// change, so memoized renders (React Compiler) see it change.
let moves: ReadonlyMap<string, OrderStatus> = new Map();
const listeners = new Set<() => void>();
const setMove = (number: string, status: OrderStatus | null) => {
  const next = new Map(moves);
  if (status) next.set(number, status);
  else next.delete(number);
  moves = next;
  listeners.forEach((listener) => listener());
};
const useMoves = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => moves,
  );

/** One tab of the shop's orders, with moves in flight already applied (a moved order leaves its tab). */
export function useShopOrders(tab: OrderTab) {
  const pending = useMoves();
  const { state, refresh } = useCatalog<ShopOrdersResponse>(listPath(tab));
  if (state.status !== "ready" || pending.size === 0) return { state, refresh };
  const counts = { ...state.data.counts };
  const orders: ShopOrderSummary[] = [];
  for (const order of state.data.orders) {
    const status = pending.get(order.number);
    if (!status || status === order.status) {
      orders.push(order);
      continue;
    }
    counts[tabOfStatus(order.status)] = Math.max(0, counts[tabOfStatus(order.status)] - 1);
    counts[tabOfStatus(status)] += 1;
    if (tabOfStatus(status) === tab) orders.push({ ...order, status, confirmBy: null });
  }
  return { state: { status: "ready" as const, data: { counts, orders } }, refresh };
}

// Return answers and refunds sent from this session, by order number, until the server has them.
type ReturnMove = { status: ReturnStatus; note: string | null };
let returnMoves: ReadonlyMap<string, ReturnMove> = new Map();
const setReturnMove = (number: string, move: ReturnMove | null) => {
  const next = new Map(returnMoves);
  if (move) next.set(number, move);
  else next.delete(number);
  returnMoves = next;
  listeners.forEach((listener) => listener());
};
const useReturnMoves = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => returnMoves,
  );

const withReturnMove = (order: ShopOrderDetail, move: ReturnMove | undefined): ShopOrderDetail =>
  move && order.return && order.return.status !== move.status
    ? { ...order, return: { ...order.return, status: move.status, shopNote: move.note ?? order.return.shopNote, canAnswer: false, canRefund: false } }
    : order;

/** One of the shop's orders, with a move in flight already applied. */
export function useShopOrder(number: string | undefined) {
  const pending = useMoves();
  const pendingReturns = useReturnMoves();
  const { state: loaded, refresh } = useCatalog<ShopOrderDetail>(number ? detailPath(number) : null);
  if (loaded.status !== "ready") return { state: loaded, refresh };
  const state = { status: "ready" as const, data: withReturnMove(loaded.data, pendingReturns.get(loaded.data.number)) };
  const status = pending.get(state.data.number);
  if (!status || status === state.data.status) return { state, refresh };
  const order: ShopOrderDetail = {
    ...state.data,
    status,
    confirmBy: null,
    actions: shopActions(status),
    events: [...state.data.events, { status, actor: "shop", note: null, at: new Date().toISOString() }],
  };
  return { state: { status: "ready" as const, data: order }, refresh };
}

/** What the success alert says for each move. */
const MOVED: Partial<Record<OrderStatus, "confirmed" | "rejected" | "cancelled" | "shipped" | "delivered" | "returned">> = {
  confirmed: "confirmed",
  rejected: "rejected",
  cancelled: "cancelled",
  shipped: "shipped",
  delivered: "delivered",
  returned: "returned",
};

/** The order and the lists read again after a move (counts and tabs change); the move shows until then. */
const readAgain = (api: ReturnType<typeof useApi>, number: string) => refreshCatalog(api, [detailPath(number), ...ORDER_TABS.map(listPath)]);

/**
 * Moves an order (confirm, reject, ship…): it shows at once with a success alert, and the request
 * runs in the background, tried twice. If it doesn't go through, the order shows as it was and an
 * error alert offers Retry; if the order moved meanwhile (the buyer cancelled), it says so instead.
 */
export function moveShopOrder(
  api: ReturnType<typeof useApi>,
  number: string,
  to: OrderStatus,
  decline: { reason: ShopDeclineReason; note: string } | null = null,
) {
  const id = `shop-order:${number}`;
  const kind = MOVED[to];
  setMove(number, to);
  if (kind) alerts.success({ id, title: i18n.t(`market.sellerOrders.moved.${kind}`), message: i18n.t("market.sellerOrders.orderNumber", { number }) });

  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(`${detailPath(number)}/status` as `/api/${string}`, {
          method: "POST",
          json: { to, ...(decline && { reason: decline.reason, note: decline.note }) },
        });
        await readAgain(api, number);
        setMove(number, null);
        return;
      } catch (err) {
        if (!(err instanceof ApiError) && delay === 0) continue;
        if (!(err instanceof ApiError) || err.status >= 500) Sentry.captureException(err, { tags: { area: "seller-orders" } });
        setMove(number, null);
        void readAgain(api, number);
        if (err instanceof ApiError && err.code === "not_allowed") {
          alerts.warning({ id, title: i18n.t("market.sellerOrders.changedTitle"), message: i18n.t("market.sellerOrders.changedBody") });
        } else {
          alerts.error({
            id,
            title: i18n.t("market.sellerOrders.moveFailed"),
            message: i18n.t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"),
            action: { label: i18n.t("alerts.retry"), onPress: () => moveShopOrder(api, number, to, decline) },
          });
        }
        return;
      }
    }
  })();
}

/** What the success alert says for each return move. */
const RETURN_MOVED = { accepted: "accepted", refused: "refused", refunded: "refunded" } as const;

/**
 * Answers a return (accept, or refuse with a note) or records the refund: it shows at once with a
 * success alert, the request runs in the background, tried twice; a failure puts it back with Retry.
 */
export function moveShopReturn(api: ReturnType<typeof useApi>, number: string, to: "accepted" | "refused" | "refunded", note: string | null = null) {
  const id = `shop-return:${number}`;
  setReturnMove(number, { status: to, note });
  alerts.success({ id, title: i18n.t(`market.returns.moved.${RETURN_MOVED[to]}`), message: i18n.t("market.sellerOrders.orderNumber", { number }) });
  const path = to === "refunded" ? `${detailPath(number)}/return/refunded` : `${detailPath(number)}/return`;
  void (async () => {
    for (const delay of [0, 1500]) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        await api(path as `/api/${string}`, { method: "POST", ...(to === "refunded" ? {} : { json: { decision: to, note } }) });
        await readAgain(api, number);
        setReturnMove(number, null);
        return;
      } catch (err) {
        if (!(err instanceof ApiError) && delay === 0) continue;
        if (!(err instanceof ApiError) || err.status >= 500) Sentry.captureException(err, { tags: { area: "seller-returns" } });
        setReturnMove(number, null);
        void readAgain(api, number);
        if (err instanceof ApiError && err.code === "not_allowed") {
          alerts.warning({ id, title: i18n.t("market.sellerOrders.changedTitle"), message: i18n.t("market.returns.changedBody") });
        } else {
          alerts.error({
            id,
            title: i18n.t("market.returns.moveFailed"),
            message: i18n.t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"),
            action: { label: i18n.t("alerts.retry"), onPress: () => moveShopReturn(api, number, to, note) },
          });
        }
        return;
      }
    }
  })();
}
