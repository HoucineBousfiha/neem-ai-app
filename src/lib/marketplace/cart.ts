import * as Sentry from "@sentry/react-native";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import { successHaptic } from "@/lib/haptics";
import { readPreferences, writePreferences } from "@/lib/preferences";
import type { CartResponse } from "@/lib/server/routes/cart";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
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
import { openQuickAdd } from "./quick-add";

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

/** Puts a removed line back, with the quantity it had. */
export function restoreToCart(offerVariantId: string, quantity: number) {
  update({ lines: addLine(stored.lines, offerVariantId, quantity) });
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

/** How many of one offer variant are in the cart. */
export function useCartQuantity(offerVariantId: string | undefined) {
  return useSyncExternalStore(subscribe, () => stored.lines.find((line) => line.offerVariantId === offerVariantId)?.quantity ?? 0);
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

const PRICE_DELAY_MS = 150;

// The cart as the server last priced it, shared by every screen that shows it. It is priced in the
// background after each change (useCartPricing, in the root layout), so the cart is ready when it opens.
type Pricing = { view: CartView | null; viewKey: string | null; failed: string | null };
let pricing: Pricing = { view: null, viewKey: null, failed: null };
const pricingListeners = new Set<() => void>();
let priceNow: (() => Promise<void>) | null = null;

function setPricing(patch: Partial<Pricing>) {
  pricing = { ...pricing, ...patch };
  pricingListeners.forEach((listener) => listener());
}
function subscribePricing(listener: () => void) {
  pricingListeners.add(listener);
  return () => {
    pricingListeners.delete(listener);
  };
}
const cartKey = (city: string, lines: readonly CartLine[]) => `${city}|${lines.map((line) => line.offerVariantId).sort().join(",")}`;

/** Keeps the cart priced for the buyer's city (mounted once, in the root layout). */
export function useCartPricing() {
  const api = useApi();
  const lines = useCartLines();
  const city = useMarketCity();
  // A stepper's taps re-price once they stop, not on each tap.
  const contents = `${cartKey(city, lines)}|${lines.map((line) => line.quantity).join(",")}`;

  useEffect(() => {
    let latest = true;
    const run = async () => {
      if (stored.lines.length === 0) return;
      const target = cartKey(city, stored.lines);
      try {
        const response = await api("/api/marketplace/cart", { method: "POST", json: { lines: stored.lines, city } });
        const view = (await response.json()) as CartView;
        // Another change is being priced: its answer is the one to show.
        if (!latest) return;
        // Lines that point at nothing any more leave the device's cart too.
        view.gone.forEach((id) => setLineQuantityLocal(id));
        setPricing({ view, viewKey: target, failed: null });
      } catch (err) {
        console.warn("Pricing the cart failed:", err);
        if (latest) setPricing({ failed: target });
        throw err;
      }
    };
    priceNow = run;
    const timer = setTimeout(() => void run().catch(() => {}), PRICE_DELAY_MS);
    return () => {
      latest = false;
      clearTimeout(timer);
    };
  }, [api, city, contents]);
}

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

/**
 * The cart priced for the buyer's city. Quantities, removals and totals follow the device's cart at
 * once (from the last prices); the server is asked again after each change (useCartPricing) and
 * when a screen showing the cart opens, for stock, prices and anything new.
 */
export function usePricedCart(): PricedCart {
  const lines = useCartLines();
  const city = useMarketCity();
  const shown = useSyncExternalStore(subscribePricing, () => pricing);

  useEffect(() => {
    // Priced already for these lines: read it again quietly, the prices may be from a while ago.
    if (pricing.viewKey !== null) void priceNow?.().catch(() => {});
  }, []);

  return useMemo<PricedCart>(() => {
    if (lines.length === 0) return { status: "empty" };
    const reprice = async () => {
      await priceNow?.();
    };
    if (!shown.view || !shown.viewKey?.startsWith(`${city}|`)) {
      return shown.failed === cartKey(city, lines)
        ? {
            status: "error",
            retry: () => {
              setPricing({ failed: null });
              void reprice().catch(() => {});
            },
          }
        : { status: "loading" };
    }
    return { status: "ready", cart: localCart(shown.view, lines, city), refresh: reprice };
  }, [lines, city, shown]);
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
 * A product card's Add: one tap puts it in the cart (its cheapest offer), with its flight to the
 * cart. A product with several sizes, or one that is in the cart already, opens the quick add sheet
 * instead: pick the size, change the quantity, without leaving the page.
 */
export function addFromCard(product: ListingCard, quantity: number) {
  if (product.sizeCount > 1 || quantity > 0) {
    openQuickAdd(product);
    return;
  }
  successHaptic();
  flyToCart(product.imagePath);
  addToCart(product.offerVariantId);
}
