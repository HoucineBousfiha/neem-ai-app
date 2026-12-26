import * as Sentry from "@sentry/react-native";
import { randomUUID } from "expo-crypto";
import { useSyncExternalStore } from "react";

import { ApiError, type useApi } from "@/lib/api";
import { readPreferences, writePreferences } from "@/lib/preferences";
import type { CheckoutResponse } from "@/lib/server/routes/checkout";
import type { CartLine } from "@/shared/marketplace";

import { removeFromCart } from "./cart";

export type PlacedCheckout = Extract<CheckoutResponse, { status: "placed" }>;
export type PlacedOrder = PlacedCheckout["orders"][number];

export type CheckoutDetails = {
  lines: CartLine[];
  /** The total shown when they tapped: a dearer one isn't ordered without asking. */
  total: number;
  city: string;
  name: string;
  phone: string;
  address: string;
  note: string;
  locale: string;
};

/** What the buyer typed last time, to fill the form in next time (kept on this device only). */
export function savedContact() {
  return readPreferences().checkoutContact ?? null;
}

// Placing an order is one tap: the confirmation screen opens at once and shows the wait there
// (rule 6). Each tap gets a request id, so a retry after a lost answer never places it twice.
export type Placement =
  | { status: "placing" }
  | { status: "placed"; result: PlacedCheckout }
  /** Something in the cart changed (stock, delivery): back to the cart, which shows what. */
  | { status: "cart_changed" }
  /** Too many orders already wait for a shop's call, or an admin blocked this number: trying again changes nothing. */
  | { status: "too_many_waiting" }
  | { status: "phone_blocked" }
  | { status: "failed"; offline: boolean };

type Entry = { placement: Placement; details: CheckoutDetails; api: ReturnType<typeof useApi> };
const placements = new Map<string, Entry>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function set(requestId: string, placement: Placement) {
  const entry = placements.get(requestId);
  if (!entry) return;
  placements.set(requestId, { ...entry, placement });
  notify();
}

async function send(requestId: string) {
  const entry = placements.get(requestId);
  if (!entry) return;
  const { details, api } = entry;
  set(requestId, { status: "placing" });
  for (const delay of [0, 1500]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      const response = await api("/api/checkout", {
        method: "POST",
        json: {
          requestId,
          lines: details.lines,
          total: details.total,
          city: details.city,
          contact: { name: details.name, phone: details.phone },
          address: details.address,
          note: details.note || null,
          locale: details.locale,
        },
      });
      const result = (await response.json()) as PlacedCheckout;
      placed(details, result);
      set(requestId, { status: "placed", result });
      return;
    } catch (err) {
      const refused = err instanceof ApiError && err.status === 409 ? (err.details as { status?: string }).status : null;
      if (refused === "cart_changed" || refused === "too_many_waiting" || refused === "phone_blocked") {
        set(requestId, { status: refused });
        return;
      }
      // A refusal (bad field, rate limit) won't change on a retry; a lost answer might.
      if (err instanceof ApiError || delay > 0) {
        if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "checkout" } });
        set(requestId, { status: "failed", offline: err instanceof TypeError });
        return;
      }
    }
  }
}

/** Ordered: those lines leave the cart, the details are kept for next time, a guest keeps the links. */
function placed(details: CheckoutDetails, result: PlacedCheckout) {
  details.lines.forEach((line) => removeFromCart(line.offerVariantId));
  const guestOrders = result.orders.flatMap((order) => (order.token ? [{ number: order.number, token: order.token, placedAt: new Date().toISOString() }] : []));
  writePreferences({
    checkoutContact: { name: details.name, phone: details.phone, address: details.address },
    ...(guestOrders.length > 0 && { guestOrders: [...guestOrders, ...(readPreferences().guestOrders ?? [])].slice(0, 50) }),
  });
}

/** Places the cart; returns the request id the confirmation screen follows. */
export function placeOrder(api: ReturnType<typeof useApi>, details: CheckoutDetails) {
  const requestId = randomUUID();
  placements.set(requestId, { placement: { status: "placing" }, details, api });
  void send(requestId);
  return requestId;
}

/** Tries the same checkout again (same request id: never placed twice). */
export function retryOrder(requestId: string) {
  void send(requestId);
}

const MISSING: Placement = { status: "failed", offline: false };

/** Where a checkout is; "failed" for an id this session doesn't know (e.g. after a restart). */
export function usePlacement(requestId: string | undefined): Placement {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => (requestId ? (placements.get(requestId)?.placement ?? MISSING) : MISSING),
  );
}
