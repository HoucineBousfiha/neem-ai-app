"use client";

import type { OrderSummary } from "@neem/marketplace";
import type { WatchKey } from "@neem/shared/live/protocol";
import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useMemo, useState } from "react";

import { asGuest, marketFetch, twice } from "@/lib/market/api";
import { guestOrders } from "@/lib/market/checkout-store";
import { useResource } from "@/lib/market/resource";
import { useWatch } from "@/lib/live";

const reloads = new Set<() => void>();
/** An order placed in this browser without an account moved on. */
export const refreshGuestOrders = () => reloads.forEach((reload) => reload());

type Orders = { status: "loading" | "error"; reload: () => void } | { status: "ready"; orders: OrderSummary[]; reload: () => void };

/** The buyer's orders, newest first: the account's, and those placed in this browser without one. */
export function useBuyerOrders(): Orders {
  const { isLoaded, isSignedIn } = useAuth();
  const mine = useResource<{ orders: OrderSummary[] }>("orders");
  const [guest, setGuest] = useState<OrderSummary[] | "loading" | "error">("loading");
  const [followed, setFollowed] = useState<WatchKey[]>([]);
  useWatch(followed);

  const load = useCallback(async () => {
    const tokens = guestOrders().map((order) => order.token);
    setFollowed(tokens.map((token) => `order:${token}` as const));
    try {
      setGuest(tokens.length === 0 ? [] : (await twice(() => marketFetch<{ orders: OrderSummary[] }>("marketplace/orders", asGuest, { method: "POST", json: { tokens } }))).orders);
    } catch {
      setGuest((before) => (Array.isArray(before) ? before : "error"));
    }
  }, []);
  useEffect(() => {
    // The state changes once the answer is in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const look = () => document.visibilityState === "visible" && void load();
    reloads.add(load);
    document.addEventListener("visibilitychange", look);
    return () => {
      reloads.delete(load);
      document.removeEventListener("visibilitychange", look);
    };
  }, [load]);

  const { data, status, reload: reloadMine } = mine;
  return useMemo<Orders>(() => {
    const reload = () => {
      setGuest((before) => (before === "error" ? "loading" : before));
      void load();
      void reloadMine();
    };
    if (guest === "error" || (isSignedIn && status === "error")) return { status: "error", reload };
    if (!isLoaded || guest === "loading" || (isSignedIn && !data)) return { status: "loading", reload };
    const all = new Map([...guest, ...(data?.orders ?? [])].map((order) => [order.number, order]));
    return { status: "ready", orders: [...all.values()].sort((a, b) => b.placedAt.localeCompare(a.placedAt)), reload };
  }, [guest, data, status, isLoaded, isSignedIn, load, reloadMine]);
}
