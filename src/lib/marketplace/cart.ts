import * as Sentry from "@sentry/react-native";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import { successHaptic } from "@/lib/haptics";
import { aboutMe, useLive, useWatch } from "@/lib/live";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { sameData } from "@/lib/same-data";
import type { CartResponse } from "@/lib/server/routes/cart";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
import {
  addToCart as addLine,
  type CartLine,
  type CartView,
  type LocalCart,
  localCart,
  mergeCarts,
  setQuantity as setLineQuantity,
} from "@/shared/marketplace";

import { flyToCart } from "./cart-flight";
import { useMarketCity } from "./city";
import { openQuickAdd } from "./quick-add";

export type { CartViewLine, CartViewShop, LocalCart, LocalLine, LocalShop } from "@/shared/marketplace";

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
// The account's cart changed on another device: this one shows it, unless it has a newer change to save.
let pull: (() => Promise<void>) | null = null;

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
      pull = async () => {
        await queue;
        const shown = stored.lines;
        // A change owed from an earlier lost save goes first.
        if (stored.dirty) return save?.(shown);
        try {
          const { lines } = (await (await api("/api/cart")).json()) as CartResponse;
          if (!cancelled && stored.lines === shown && !sameData(lines, shown)) update({ lines }, { local: true });
        } catch {
          // Offline: the next change, or coming back to the app, asks again.
        }
      };
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      save = null;
      pull = null;
    };
  }, [userId, api]);

  useLive((change) => {
    if (aboutMe(change, "cart")) void pull?.();
  });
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

  // A price, the stock or a delivery fee moved, or anything may have.
  const view = useSyncExternalStore(subscribePricing, () => pricing.view);
  useWatch(useMemo(() => (view?.shops ?? []).flatMap((group) => [`storefront:${group.shop.slug}` as const, ...group.lines.map((line) => `product:${line.product.slug}` as const)]), [view]));
  useLive((change) => {
    const about = change === null || (view?.shops.some((group) => (change.scope === "storefront" ? group.shop.slug === change.id : change.scope === "product" && group.lines.some((line) => line.product.slug === change.id))) ?? false);
    if (about) void priceNow?.().catch(() => {});
  });
}

export type PricedCart =
  | { status: "empty" }
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "ready"; cart: LocalCart; refresh: () => Promise<void> };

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
