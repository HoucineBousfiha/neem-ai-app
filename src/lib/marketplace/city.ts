import { useSyncExternalStore } from "react";

import { readPreferences, writePreferences } from "@/lib/preferences";

// The city the marketplace shows offers for (PLAN.md 7.2: Home's city picker, checkout). Kept on the
// device for guests and members alike; Casablanca, the largest market, until the buyer picks one.
export const DEFAULT_CITY = "casablanca";

let current: string = readPreferences().marketCity ?? DEFAULT_CITY;
const listeners = new Set<() => void>();

/** Picks the delivery city: every screen showing prices follows. */
export function setMarketCity(city: string) {
  if (city === current) return;
  current = city;
  writePreferences({ marketCity: city });
  listeners.forEach((listener) => listener());
}

/** The delivery city's id right now, for code outside a screen. */
export const marketCity = () => current;

/** The delivery city's id (a cities.id), updated when the buyer picks another. */
export function useMarketCity() {
  return useSyncExternalStore(subscribe, () => current);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
