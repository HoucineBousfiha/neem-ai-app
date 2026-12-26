"use client";

import type { CartLine, CheckoutResult } from "@neem/marketplace";
import { useSyncExternalStore } from "react";

import { ensureAccount } from "../account";
import { ApiError, type GetToken, marketFetch } from "./api";
import { removeOrdered } from "./cart-store";
import { type Contact, type GuestOrder, readStored, writeStored } from "./storage";

// Placing an order is one tap: the confirmation page opens at once and shows the wait there (rule
// 6). Each tap has a request id, so trying again never places it twice. It is kept for the tab
// (sessionStorage), so reloading the confirmation shows it again, or finishes what was sending.

export type PlacedCheckout = Extract<CheckoutResult, { status: "placed" }>;
export type Details = Contact & { lines: CartLine[]; /** What they were shown to pay. */ total: number; city: string; note: string; locale: string };
type State = { status: "placing" } | { status: "placed"; result: PlacedCheckout } | { status: "cart_changed" } | { status: "too_many_waiting" } | { status: "phone_blocked" } | { status: "failed"; offline: boolean };
type Placement = { requestId: string; details: Details; state: State };

const KEY = "neem.market.placement";
let placement: Placement | null = null;
let restored = false;
let sending: string | null = null;
const listeners = new Set<() => void>();

function current() {
  if (!restored) {
    restored = true;
    try {
      placement = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Placement | null;
    } catch {
      placement = null;
    }
  }
  return placement;
}

function set(next: Placement) {
  restored = true;
  placement = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept in memory for this page.
  }
  listeners.forEach((listener) => listener());
}

/** Sends (or sends again) the checkout in progress. */
export async function sendOrder(getToken: GetToken) {
  const asked = current();
  if (!asked || sending === asked.requestId || asked.state.status === "placed") return;
  sending = asked.requestId;
  const { requestId, details } = asked;
  const settle = (state: State) => {
    // Another order may have started meanwhile: this answer is no longer on screen.
    if (current()?.requestId === requestId) set({ requestId, details, state });
  };
  settle({ status: "placing" });
  for (const delay of [0, 1500]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      await ensureAccount(getToken);
      const result = await marketFetch<PlacedCheckout>("checkout", getToken, {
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
      removeOrdered(details.lines.map((line) => line.offerVariantId));
      writeStored("contact", { name: details.name, phone: details.phone, address: details.address } satisfies Contact);
      const mine = result.orders.flatMap((order) => (order.token ? [{ number: order.number, token: order.token, placedAt: new Date().toISOString() }] : []));
      if (mine.length > 0) keepGuestOrders(mine);
      settle({ status: "placed", result });
      break;
    } catch (err) {
      const refused = err instanceof ApiError && err.status === 409 ? err.body?.status : null;
      if (refused === "cart_changed" || refused === "too_many_waiting" || refused === "phone_blocked") {
        settle({ status: refused });
        break;
      }
      // A refusal won't change on a second try; a lost answer might.
      if ((err instanceof ApiError && err.status < 500) || delay > 0) {
        settle({ status: "failed", offline: !(err instanceof ApiError) });
        break;
      }
    }
  }
  sending = null;
}

export function placeOrder(details: Details, getToken: GetToken) {
  set({ requestId: crypto.randomUUID(), details, state: { status: "placing" } });
  void sendOrder(getToken);
}

export const usePlacement = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    current,
    () => null,
  );

/** The private links of orders placed in this browser without an account. */
export const guestOrders = () => readStored<GuestOrder[]>("orders") ?? [];
function keepGuestOrders(orders: GuestOrder[]) {
  const known = guestOrders().filter((order) => !orders.some((fresh) => fresh.number === order.number));
  writeStored("orders", [...orders, ...known].slice(0, 50));
}
