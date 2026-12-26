"use client";

import { addToCart as addLine, type CartLine, type CartView, type LocalCart, localCart, mergeCarts, setQuantity } from "@neem/marketplace";
import { useAuth } from "@clerk/nextjs";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { ensureAccount } from "../account";
import { useLive, useWatch } from "../live";
import { asGuest, marketFetch } from "./api";
import { onStored, readStored, writeStored } from "./storage";

// The cart (PLAN.md 7.2), as the app keeps it: in this browser, so adding is instant and needs no
// account. Signed in, it is also the account's: each change is saved to it, a guest's cart joins it
// at sign-in, and signing out empties the browser's. It holds what and how many only; prices, stock
// and delivery come from the API each time.

type Stored = { lines: CartLine[]; owner: string | null; dirty: boolean };
type Pricing = { view: CartView | null; key: string | null; failed: string | null };

const EMPTY: Stored = { lines: [], owner: null, dirty: false };
const NOTHING_PRICED: Pricing = { view: null, key: null, failed: null };

let stored: Stored | null = null;
let pricing = NOTHING_PRICED;
let save: ((lines: CartLine[]) => void) | null = null;
let pull: (() => Promise<void>) | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

const read = () => (stored ??= readStored<Stored>("cart") ?? EMPTY);

function update(patch: Partial<Stored>, { local = false } = {}) {
  const before = read();
  stored = { ...before, ...patch };
  // A change the buyer made to an account's cart is owed to that account.
  if (!local && "lines" in patch && stored.owner !== null) stored = { ...stored, dirty: true };
  writeStored("cart", stored);
  notify();
  if (!local && "lines" in patch) save?.(stored.lines);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const stop = onStored("cart", () => {
    stored = null;
    listener();
  });
  return () => {
    listeners.delete(listener);
    stop();
  };
}

export const addToCart = (offerVariantId: string, quantity = 1) => update({ lines: addLine(read().lines, offerVariantId, quantity) });
export const setCartQuantity = (offerVariantId: string, quantity: number) => update({ lines: setQuantity(read().lines, offerVariantId, quantity) });
/** These were ordered: they leave the cart. */
export const removeOrdered = (ids: readonly string[]) => update({ lines: read().lines.filter((line) => !ids.includes(line.offerVariantId)) });

const NO_LINES: CartLine[] = [];
export const useCartLines = () => useSyncExternalStore(subscribe, () => read().lines, () => NO_LINES);
export const useCartCount = () => useCartLines().reduce((total, line) => total + line.quantity, 0);
export const useCartQuantity = (offerVariantId: string | undefined) => useCartLines().find((line) => line.offerVariantId === offerVariantId)?.quantity ?? 0;

/** The account's cart changed on another device: this one shows it, unless it has a newer change to save. */
export const refreshCart = () => pull?.();

/** Keeps the browser's cart and the signed-in account's in step (once, in the marketplace layout). */
export function useCartSync() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn && read().owner !== null) update(EMPTY, { local: true });
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    if (!isSignedIn || !userId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One save after another, so an older cart never lands after a newer one.
    let queue = Promise.resolve();
    const put = (lines: CartLine[]) => {
      queue = queue.then(async () => {
        try {
          await marketFetch("cart", getToken, { method: "PUT", json: { lines } });
          if (!stopped && read().lines === lines) update({ dirty: false }, { local: true });
        } catch {
          // Still owed: the next change or the next visit sends it again.
        }
      });
    };
    void (async () => {
      let account: CartLine[];
      try {
        await ensureAccount(getToken);
        account = (await marketFetch<{ lines: CartLine[] }>("cart", getToken)).lines;
      } catch {
        return;
      }
      if (stopped) return;
      const mine = read();
      if (mine.owner === userId && !mine.dirty) {
        update({ lines: account }, { local: true });
      } else {
        const lines = mine.owner === userId ? mine.lines : mergeCarts(account, mine.owner === null ? mine.lines : []);
        update({ lines, owner: userId, dirty: true }, { local: true });
        put(lines);
      }
      save = (lines) => {
        clearTimeout(timer);
        timer = setTimeout(() => put(lines), 600);
      };
      pull = async () => {
        await queue;
        const shown = read();
        // A change owed from an earlier lost save goes first.
        if (shown.dirty) return save?.(shown.lines);
        try {
          const { lines } = await marketFetch<{ lines: CartLine[] }>("cart", getToken);
          if (!stopped && read().lines === shown.lines && JSON.stringify(lines) !== JSON.stringify(shown.lines)) update({ lines }, { local: true });
        } catch {
          // The next change, or coming back to the page, asks again.
        }
      };
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      save = null;
      pull = null;
    };
  }, [isSignedIn, userId, getToken]);
}

function setPricing(patch: Partial<Pricing>) {
  pricing = { ...pricing, ...patch };
  notify();
}
const keyOf = (city: string, lines: readonly CartLine[]) => `${city}|${lines.map((line) => line.offerVariantId).sort().join(",")}`;

export type PricedCart = { status: "empty" } | { status: "loading" } | { status: "error"; retry: () => void } | { status: "ready"; cart: LocalCart };

/**
 * The cart priced for the city. Quantities and totals follow the buyer's taps at once, from the last
 * prices read; the API is asked again after each change, and when a page showing the cart opens.
 */
export function usePricedCart(city: string): PricedCart {
  const lines = useCartLines();
  const shown = useSyncExternalStore(subscribe, () => pricing, () => NOTHING_PRICED);
  const priceNow = useRef<() => void>(undefined);
  useWatch(useMemo(() => (shown.view?.shops ?? []).flatMap((group) => [`storefront:${group.shop.slug}` as const, ...group.lines.map((line) => `product:${line.product.slug}` as const)]), [shown.view]));
  // A price, the stock or a delivery fee moved, or anything may have.
  useLive((change) => {
    if (change === null || change.scope === "product" || change.scope === "storefront") priceNow.current?.();
  });
  const contents = `${keyOf(city, lines)}|${lines.map((line) => line.quantity).join(",")}`;

  useEffect(() => {
    let latest = true;
    const run = async () => {
      const asked = read().lines;
      if (asked.length === 0) return;
      const key = keyOf(city, asked);
      try {
        const view = await marketFetch<CartView>("marketplace/cart", asGuest, { method: "POST", json: { lines: asked, city } });
        if (!latest) return;
        const left = read().lines.filter((line) => !view.gone.includes(line.offerVariantId));
        if (left.length !== read().lines.length) update({ lines: left });
        setPricing({ view, key, failed: null });
      } catch {
        if (latest) setPricing({ failed: key });
      }
    };
    priceNow.current = () => void run();
    // A few quick taps ask once.
    const timer = setTimeout(run, 150);
    return () => {
      latest = false;
      clearTimeout(timer);
    };
  }, [city, contents]);

  return useMemo<PricedCart>(() => {
    if (lines.length === 0) return { status: "empty" };
    if (!shown.view || !shown.key?.startsWith(`${city}|`)) {
      if (shown.failed !== keyOf(city, lines)) return { status: "loading" };
      return {
        status: "error",
        retry: () => {
          setPricing({ failed: null });
          priceNow.current?.();
        },
      };
    }
    return { status: "ready", cart: localCart(shown.view, lines, city) };
  }, [lines, city, shown]);
}

const never = () => () => {};
/** False while the server's page is taken over: the cart in this browser isn't known yet. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);
