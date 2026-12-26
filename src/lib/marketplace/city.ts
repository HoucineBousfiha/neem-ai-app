import { useEffect, useRef, useSyncExternalStore } from "react";

import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { readPreferences, writePreferences } from "@/lib/preferences";

// The city the marketplace shows offers for (PLAN.md 7.2: Home's city picker, checkout). A guest's is
// kept on the device; an account has one city, the same on the phone and the website (PLAN.md 7.13).
// Casablanca, the largest market, until the buyer picks one.
export const DEFAULT_CITY = "casablanca";

const saved = readPreferences();
type Store = {
  city: string;
  /** Picked here and not in the account yet: it wins over the account's. */
  unsaved: boolean;
};
let store: Store = { city: saved.marketCity ?? DEFAULT_CITY, unsaved: saved.marketCityUnsaved ?? false };
const listeners = new Set<() => void>();
function set(next: Store) {
  store = next;
  writePreferences({ marketCity: next.city, marketCityUnsaved: next.unsaved });
  listeners.forEach((listener) => listener());
}

/** Picks the delivery city: every screen showing prices follows, then the person's other devices. */
export function setMarketCity(city: string) {
  if (city !== store.city) set({ city, unsaved: true });
}

/** The delivery city's id right now, for code outside a screen. */
export const marketCity = () => store.city;

/** The delivery city's id (a cities.id), updated when the buyer picks another. */
export const useMarketCity = () => useSyncExternalStore(subscribe, marketCity);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const RETRY_MS = 3000;

/**
 * Keeps this device and the account on one city (mounted once, at the root). A city just picked here
 * goes to the account; one picked elsewhere comes from it, live. A save that fails is tried again now,
 * then the next time the account is read.
 */
export function useCitySync() {
  const api = useApi();
  const { state, patch } = useAccount();
  const { city, unsaved } = useSyncExternalStore(subscribe, () => store);
  const account = state.status === "ready" ? state.account : null;
  const saving = useRef<string | null>(null);
  const read = useRef(account);
  /** An account read before this device's city reached it: its city is the old one. */
  const outdated = useRef<typeof account>(null);

  useEffect(() => {
    read.current = account;
    if (!account || account === outdated.current) return;
    // Picked before accounts had a city: this device's becomes the account's.
    const first = account.cityId === null && readPreferences().marketCity !== undefined;
    if (!unsaved && !first) {
      if (account.cityId && account.cityId !== city) set({ city: account.cityId, unsaved: false });
      return;
    }
    if (saving.current === city) return;
    saving.current = city;
    void (async () => {
      for (const delay of [0, RETRY_MS]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (store.city !== city) break;
        try {
          await api("/api/me/city", { method: "PUT", json: { cityId: city } });
          if (store.city === city) {
            outdated.current = read.current;
            patch({ cityId: city });
            set({ city, unsaved: false });
          }
          break;
        } catch (err) {
          if (delay > 0) console.warn("Saving the city failed:", err);
        }
      }
      if (saving.current === city) saving.current = null;
    })();
  }, [account, city, unsaved, api, patch]);
}
