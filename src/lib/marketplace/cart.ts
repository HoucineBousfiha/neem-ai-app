import * as Sentry from "@sentry/react-native";
import { router } from "expo-router";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import { successHaptic } from "@/lib/haptics";
import { readPreferences, writePreferences } from "@/lib/preferences";
import type { CartResponse } from "@/lib/server/routes/cart";
import type { MarketplaceCartResponse } from "@/lib/server/routes/marketplace/cart";
import {
  addToCart as addLine,
  type CartLine,
  MAX_QUANTITY_PER_LINE,
  mergeCarts,
  quoteDelivery,
  setQuantity as setLineQuantity,
} from "@/shared/marketplace";

import { flyToCart } from "./cart-flight";
import { useMarketCity } from "./city";

export type CartView = MarketplaceCartResponse;
export type CartViewShop = CartView["shops"][number];
export type CartViewLine = CartViewShop["lines"][number];

// The cart (PLAN.md 7.2) lives on the device, guest or not, so Add to cart is instant and works
// offline. Signed in, the device's cart is also the account's: each change is saved to it in the
// background, a guest's cart joins it at sign-in, and signing out leaves it on the account and
// empties the device. The device only holds what and how many: prices, stock and delivery are
// always read from the server (usePricedCart).

type Stored = { lines: CartLine[]; owner: string | null; dirty: boolean };

let stored: Stored = readPreferences().cart ?? { lines: [], owner: null, dirty: false };
const listeners = new Set<() => void>();
// Set while a signed-in account's cart is in step with the device: saves each change to it.
let save: ((lines: CartLine[]) => void) | null = null;

function update(patch: Partial<Stored>, { local = false } = {}) {
  stored = { ...stored, ...patch };
  // A change the buyer made, on a device holding an account's cart, is owed to that account.
  if (!local && "lines" in patch && stored.owner !== null) stored.dirty = true;
  writePreferences({ cart: stored });
  listeners.forEach((listener) => listener());
  if (!local && "lines" in patch) save?.(stored.lines);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Adds one of an offer variant (a size from one shop), or one more of it. */
export function addToCart(offerVariantId: string) {
  update({ lines: addLine(stored.lines, offerVariantId) });
}

/** Sets a line's quantity; 0 removes it. */
export function setCartQuantity(offerVariantId: string, quantity: number) {
  update({ lines: setLineQuantity(stored.lines, offerVariantId, quantity) });
}

export function removeFromCart(offerVariantId: string) {
  setCartQuantity(offerVariantId, 0);
}

/** The cart's lines, in the order they were added. */
export function useCartLines() {
  return useSyncExternalStore(subscribe, () => stored.lines);
}

/** Units in the cart (the tab's badge). */
export function useCartCount() {
  return useSyncExternalStore(subscribe, () => stored.lines.reduce((total, line) => total + line.quantity, 0));
}

/** The ids of the offer variants in the cart (cards show "In cart"). */
export function useCartIds() {
  const lines = useCartLines();
  return useMemo(() => new Set(lines.map((line) => line.offerVariantId)), [lines]);
}

const SAVE_DELAY_MS = 600;

/**
 * Keeps the device's cart and the signed-in account's saved cart in step (mounted once, in the root
 * layout). `userId` is the signed-in account once its row exists (the account is ready), else null;
 * `signedOut` is true once Clerk knows nobody is signed in.
 */
export function useCartSync(userId: string | null, signedOut: boolean) {
  const api = useApi();

  // Signed out: the cart was the account's, so it stays there and the device starts empty.
  useEffect(() => {
    if (signedOut && stored.owner !== null) update({ lines: [], owner: null, dirty: false }, { local: true });
  }, [signedOut]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // Saves run one after another, so an older cart never lands after a newer one.
    let queue = Promise.resolve();
    const put = (lines: CartLine[]) => {
      queue = queue.then(async () => {
        try {
          await api("/api/cart", { method: "PUT", json: { lines } });
          if (!cancelled && stored.lines === lines) update({ dirty: false }, { local: true });
        } catch (err) {
          // Still dirty: the next change, or the next launch, sends the cart again.
          if ((err as { status?: number }).status !== undefined) Sentry.captureException(err, { tags: { area: "cart-sync" } });
        }
      });
    };

    void (async () => {
      let account: CartLine[];
      try {
        account = ((await (await api("/api/cart")).json()) as CartResponse).lines;
      } catch {
        return; // Offline: the device's cart still works, and the next launch tries again.
      }
      if (cancelled) return;
      if (stored.owner === userId && !stored.dirty) {
        // In step already: the account's copy wins (another device may have changed it).
        update({ lines: account }, { local: true });
      } else {
        // A guest's cart joins the account's; a cart owed to this account is sent as it is.
        const lines = stored.owner === userId ? stored.lines : mergeCarts(account, stored.owner === null ? stored.lines : []);
        update({ lines, owner: userId, dirty: true }, { local: true });
        put(lines);
      }
      save = (lines) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => put(lines), SAVE_DELAY_MS);
      };
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      save = null;
    };
  }, [userId, api]);
}

// The last priced cart, kept for the session, so the Cart tab shows at once when it opens again.
let lastView: { key: string; view: CartView } | null = null;

export type PricedCart =
  | { status: "empty" }
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "ready"; cart: LocalCart; refresh: () => Promise<void> };

export type LocalLine = CartViewLine & { lineTotal: number; max: number };
export type LocalShop = Omit<CartViewShop, "lines"> & { lines: LocalLine[] };
export type LocalCart = {
  shops: LocalShop[];
  itemCount: number;
  subtotal: number;
  deliveryTotal: number;
  grandTotal: number;
  orderable: boolean;
  /** Lines added since the last pricing, still being priced. */
  pending: number;
};

const PRICE_DELAY_MS = 250;

/**
 * The cart priced for the buyer's city. Quantities, removals and totals follow the device's cart at
 * once (from the last prices); the server is asked again shortly after each change, for stock,
 * prices and anything new.
 */
export function usePricedCart(): PricedCart {
  const api = useApi();
  const lines = useCartLines();
  const city = useMarketCity();
  const key = `${city}|${lines.map((line) => line.offerVariantId).sort().join(",")}`;
  const [view, setView] = useState(lastView);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Quantities change prices only through stock problems: send the latest ones, but a stepper's taps
  // re-price once they stop, not on each tap.
  const quantities = lines.map((line) => line.quantity).join(",");

  const price = useMemo(
    () => async (target: string) => {
      // The cart as it is now (a stepper may have moved since this was scheduled).
      const response = await api("/api/marketplace/cart", { method: "POST", json: { lines: stored.lines, city } });
      const value = (await response.json()) as CartView;
      // Lines that point at nothing any more leave the device's cart too.
      value.gone.forEach((id) => setLineQuantityLocal(id));
      lastView = { key: target, view: value };
      setView(lastView);
      setFailed(null);
    },
    [api, city],
  );

  useEffect(() => {
    if (lines.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      price(key).catch((err: unknown) => {
        if (cancelled) return;
        console.warn("Pricing the cart failed:", err);
        setFailed(key);
      });
    }, PRICE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- quantities stand for the lines' quantities
  }, [key, quantities, attempt, price]);

  return useMemo<PricedCart>(() => {
    if (lines.length === 0) return { status: "empty" };
    if (!view || !view.key.startsWith(`${city}|`)) {
      return failed === key ? { status: "error", retry: () => setAttempt((n) => n + 1) } : { status: "loading" };
    }
    return { status: "ready", cart: localCart(view.view, lines, city), refresh: () => price(key) };
  }, [lines, view, city, failed, key, price]);
}

// Drops a line the server says is gone, without it counting as the buyer's change.
function setLineQuantityLocal(offerVariantId: string) {
  if (!stored.lines.some((line) => line.offerVariantId === offerVariantId)) return;
  update({ lines: setLineQuantity(stored.lines, offerVariantId, 0) });
}

/** The priced cart, with the device's current quantities and lines (totals and delivery redone). */
function localCart(view: CartView, lines: readonly CartLine[], cityId: string): LocalCart {
  const quantityOf = new Map(lines.map((line) => [line.offerVariantId, line.quantity]));
  const priced = new Set(view.shops.flatMap((shop) => shop.lines.map((line) => line.offerVariantId)));
  const shops: LocalShop[] = [];
  for (const shop of view.shops) {
    const shopLines: LocalLine[] = [];
    for (const line of shop.lines) {
      const quantity = quantityOf.get(line.offerVariantId);
      if (quantity === undefined) continue;
      const max = Math.max(1, Math.min(line.available, MAX_QUANTITY_PER_LINE));
      const problem =
        line.problem === "unavailable" || line.problem === "out_of_stock"
          ? line.problem
          : quantity > line.available
            ? "not_enough_stock"
            : null;
      shopLines.push({ ...line, quantity, problem, lineTotal: line.unitPrice * quantity, max });
    }
    if (shopLines.length === 0) continue;
    const subtotal = shopLines.reduce((total, line) => total + line.lineTotal, 0);
    const delivery: CartViewShop["delivery"] = shop.delivery.delivers
      ? (() => {
          const zone = { cityId, fee: shop.delivery.baseFee, freeOver: shop.delivery.freeOver, etaDays: shop.delivery.etaDays };
          const quote = quoteDelivery([zone], cityId, subtotal);
          return quote.delivers ? { ...shop.delivery, fee: quote.fee, free: quote.free } : { delivers: false };
        })()
      : { delivers: false };
    const fee = delivery.delivers ? delivery.fee : 0;
    shops.push({ ...shop, lines: shopLines, subtotal, delivery, total: subtotal + fee });
  }
  const all = shops.flatMap((shop) => shop.lines);
  const pending = lines.filter((line) => !priced.has(line.offerVariantId) && !view.gone.includes(line.offerVariantId)).length;
  return {
    shops,
    itemCount: all.reduce((total, line) => total + line.quantity, 0),
    subtotal: shops.reduce((total, shop) => total + shop.subtotal, 0),
    deliveryTotal: shops.reduce((total, shop) => total + (shop.delivery.delivers ? shop.delivery.fee : 0), 0),
    grandTotal: shops.reduce((total, shop) => total + shop.total, 0),
    orderable: shops.length > 0 && pending === 0 && all.every((line) => line.problem === null) && shops.every((shop) => shop.delivery.delivers),
    pending,
  };
}

/**
 * A product card's cart button: adds the card's offer (its cheapest size from that shop), with a
 * tick and its flight to the cart (`imagePath`: the card's photo); once it's in the cart, the same
 * button opens the cart.
 */
export function useCardCart() {
  const ids = useCartIds();
  return {
    inCart: (offerVariantId: string) => ids.has(offerVariantId),
    add: (offerVariantId: string, imagePath: string | null = null) => {
      if (ids.has(offerVariantId)) {
        router.navigate("/cart");
        return;
      }
      successHaptic();
      flyToCart(imagePath);
      addToCart(offerVariantId);
    },
  };
}
