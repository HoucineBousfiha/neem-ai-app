import { useIsFocused } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
import type { CartSuggestionsResponse } from "@/lib/server/routes/marketplace/cart/suggestions";

import { useCartLines } from "./cart";
import { useMarketCity } from "./city";

// Kept for the session, so the cart opens with its suggestions already there.
type List = { key: string; products: ListingCard[] | null };
let last: List | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
function show(list: List) {
  last = list;
  listeners.forEach((listener) => listener());
}

/**
 * What to suggest under the cart, from what is in it (server/marketplace/recommend.ts). Read when the
 * cart opens with something new in it. While it is on screen the list stays still: adding from it
 * must not move the cards under the buyer's finger. Null while the first list loads or if it can't be read.
 */
export function useCartSuggestions(): { products: ListingCard[] | null; loading: boolean } {
  const api = useApi();
  const city = useMarketCity();
  const lines = useCartLines();
  const focused = useIsFocused();
  const list = useSyncExternalStore(subscribe, () => last);
  const empty = lines.length === 0;

  useEffect(() => {
    if (!focused || empty) return;
    const key = `${city}|${lines.map((line) => line.offerVariantId).join(",")}`;
    if (last?.key === key && last.products) return;
    api("/api/marketplace/cart/suggestions", { method: "POST", json: { lines, city } })
      .then(async (response) => show({ key, products: ((await response.json()) as CartSuggestionsResponse).products }))
      .catch((err: unknown) => {
        // Nothing to suggest is not an error to report: the cart itself still works.
        console.warn("Loading the cart's suggestions failed:", err);
        show({ key, products: last?.products ?? null });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read on opening, not on each change (see above)
  }, [focused, empty, city, api]);

  return { products: list?.products ?? null, loading: list === null };
}
