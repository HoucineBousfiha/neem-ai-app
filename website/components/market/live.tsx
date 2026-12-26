"use client";

import type { WatchKey } from "@neem/shared/live/protocol";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useLive, useLiveConnection, useWatch } from "@/lib/live";
import { refreshCart } from "@/lib/market/cart-store";
import { askFresh } from "@/lib/market/fresh-cookie";
import { refreshHistory } from "@/lib/market/history-store";
import { refreshResources } from "@/lib/market/resource";

import { refreshGuestOrders } from "./account/use-orders";

/** The account's data each change is about, by its API address. */
const ABOUT: Record<string, string[]> = {
  favorites: ["favorites"],
  follows: ["follows"],
  inbox: ["notifications"],
  simulations: ["simulations"],
  routines: ["routines"],
  account: ["me"],
  admin: ["me"],
  orders: ["orders"],
  shop: ["my-shop"],
  chats: ["chats"],
};

/** Keeps what the marketplace pages show of the account as it is on the phone (once, in the provider). */
export function LiveAccount() {
  useLiveConnection();
  useLive((change) => {
    if (change === null) {
      void refreshCart();
      refreshHistory();
      refreshGuestOrders();
      void refreshResources(...new Set(Object.values(ABOUT).flat()));
      return;
    }
    if (change.scope === "order") return refreshGuestOrders();
    if (change.scope !== "me") return;
    if (change.what === "cart") void refreshCart();
    else if (change.what === "history") refreshHistory();
    else void refreshResources(...(ABOUT[change.what] ?? []));
  });
  return null;
}

/** Follows a product's or a shop's page: a new price, stock or review shows without reloading. */
export function LivePage({ keys }: { keys: WatchKey[] }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useWatch(keys);
  useLive((change) => {
    if (change !== null && !keys.includes(`${change.scope}:${change.id}` as WatchKey)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      askFresh();
      router.refresh();
    }, 250);
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return null;
}
