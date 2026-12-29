"use client";

import { CATALOG, type LiveChange, type WatchKey } from "@neem/shared/live/protocol";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef } from "react";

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
  to_try: ["me/to-try"],
  routines: ["routines"],
  account: ["me"],
  admin: ["me"],
  orders: ["orders"],
  shop: ["my-shop"],
  chats: ["chats"],
};

const WHOLE_CATALOG: WatchKey[] = [CATALOG];
/** The catalog changed and no list has been read since: the browser may still hold the pages it opened before. */
let listsOutdated = false;

/** Runs once after a change to what `keys` name (several at once count as one). */
export function useChanged(keys: readonly WatchKey[], run: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useWatch(keys);
  useLive((change: LiveChange | null) => {
    if (change !== null && !keys.includes(`${change.scope}:${change.id}` as WatchKey)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current(), 250);
  });
  useEffect(() => () => clearTimeout(timer.current), []);
}

/** Keeps what the marketplace pages show of the account as it is on the phone (once, in the provider). */
export function LiveAccount() {
  useLiveConnection();
  useWatch(WHOLE_CATALOG);
  useLive((change) => {
    // Any page opened from now on reads the catalog as it is.
    if (change === null || change.scope === "catalog") {
      askFresh();
      listsOutdated = true;
    }
    if (change?.scope === "shop" && change.what === "products") void refreshResources("my-shop/products");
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

/** Follows what a page shows: a new price, stock or review, and on a list a new product, show without reloading. */
export function LivePage({ keys, old }: { keys: WatchKey[]; /** `showsOldCopy()`: it came at once from an earlier reading, and is read again now. */ old: boolean }) {
  const router = useRouter();
  const isList = keys.includes(CATALOG);
  const refresh = () => {
    if (isList) listsOutdated = false;
    askFresh();
    router.refresh();
  };
  useChanged(keys, refresh);
  // Come back to by Back: the page the browser kept is from before the change.
  const outdated = useRef(refresh);
  useEffect(() => {
    if (isList && listsOutdated) outdated.current();
  }, [isList]);
  const again = useRef(false);
  useEffect(() => {
    // Once, whatever comes back; the next page shown here (another category) starts over.
    if (!old || again.current) {
      again.current = old;
      return;
    }
    again.current = true;
    askFresh({ once: true });
    startTransition(() => router.refresh());
  }, [old, router]);
  return null;
}
