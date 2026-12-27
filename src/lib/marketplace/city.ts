import { useEffect, useRef, useSyncExternalStore } from "react";

import { useAccount } from "@/lib/account";
import { useApi } from "@/lib/api";
import { useMarketplaceMeta, useRefreshMarketplaceMeta } from "@/lib/marketplace-meta";
import { readPreferences, writePreferences } from "@/lib/preferences";
import { type Area, deliverTo, everyCity, isComplete, knownArea, onlyCity, parseArea, writeArea } from "@/shared/marketplace/area";

// The cities whose products show and the one orders go to (PLAN.md 7.17). A guest's are kept on the
// device; an account has one choice, the same on the phone and the website (PLAN.md 7.13). Until the
// buyer says where they are, every city's products show, with Casablanca, the largest market, as the
// delivery city.
export const DEFAULT_CITY = "casablanca";

const saved = readPreferences();
type Store = {
  area: Area;
  /** The buyer's own choice, not the default. */
  picked: boolean;
  /** Picked here and not in the account yet: it wins over the account's. */
  unsaved: boolean;
};
const kept = parseArea(saved.marketArea ?? saved.marketCity);
let store: Store = { area: kept.city ? kept : everyCity(onlyCity(DEFAULT_CITY)), picked: kept.city !== null, unsaved: saved.marketCityUnsaved ?? false };
const listeners = new Set<() => void>();
function set(area: Area, unsaved: boolean) {
  // The same choice stays the same object, so the screens showing it don't draw again.
  store = { area: writeArea(area) === writeArea(store.area) ? store.area : area, picked: true, unsaved };
  writePreferences({ marketArea: writeArea(area), marketCity: undefined, marketCityUnsaved: unsaved });
  listeners.forEach((listener) => listener());
}

/** Picks the cities shown and the delivery city: every screen follows, then the person's other devices. */
export function setMarketArea(area: Area) {
  if (!isComplete(area) || (store.picked && writeArea(area) === writeArea(store.area))) return;
  set(area, true);
}

/** Picks where orders go; the cities shown stay (it joins them). */
export const setMarketCity = (city: string) => setMarketArea(deliverTo(store.area, city));

export const marketArea = () => store.area;
/** The delivery city's id right now, for code outside a screen. */
export const marketCity = () => store.area.city ?? DEFAULT_CITY;
/** What a read of products sends as `city` (the area's word). */
const areaWord = () => writeArea(store.area);

export const useMarketArea = () => useSyncExternalStore(subscribe, marketArea);
/** The delivery city's id (a cities.id): fees, the cart and the checkout. For what to list, `useShownCities`. */
export const useMarketCity = () => useSyncExternalStore(subscribe, marketCity);
/** The cities whose products show, as the API's `city` parameter. */
export const useShownCities = () => useSyncExternalStore(subscribe, areaWord);
export const shownCities = areaWord;
/**
 * The same with every city, for what is the person's own (favorites, history, a scan): nothing they
 * kept is hidden, the card says where it goes.
 */
export const useEveryCity = () => useSyncExternalStore(subscribe, () => writeArea(everyCity(store.area)));
/** Whether the buyer (or their account) ever said a city. */
export const useCityPicked = () => useSyncExternalStore(subscribe, () => store.picked);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const RETRY_MS = 3000;

/**
 * Keeps this device and the account on one choice (mounted once, at the root). What was just picked
 * here goes to the account; what was picked elsewhere comes from it, live. A save that fails is tried
 * again now, then the next time the account is read. A city Neem no longer serves leaves the choice.
 */
export function useCitySync() {
  const api = useApi();
  const { state, patch } = useAccount();
  const { area, unsaved, picked } = useSyncExternalStore(subscribe, () => store);
  const word = writeArea(area);
  const account = state.status === "ready" ? state.account : null;
  const saving = useRef<string | null>(null);
  const read = useRef(account);
  /** An account read before this device's choice reached it: its cities are the old ones. */
  const outdated = useRef<typeof account>(null);

  const meta = useMarketplaceMeta();
  const cities = meta.status === "ready" ? meta.meta.cities : null;
  const refreshMeta = useRefreshMarketplaceMeta();
  const checked = useRef<string | null>(null);
  useEffect(() => {
    const served = (list: { id: string }[]) => knownArea(store.area, list.map((city) => city.id), DEFAULT_CITY);
    if (!cities || cities.length === 0 || !picked || served(cities) === area || checked.current === word) return;
    // A city this list doesn't have may also be new since it was read: read it again before deciding.
    checked.current = word;
    void refreshMeta()
      .then((fresh) => {
        const known = served(fresh.cities);
        if (fresh.cities.length > 0 && known !== store.area) set(known, true);
      })
      .catch(() => {
        checked.current = null;
      });
  }, [cities, area, word, picked, refreshMeta]);

  useEffect(() => {
    read.current = account;
    if (!account || account === outdated.current) return;
    // Picked as a guest, before the account had any: this device's becomes the account's.
    const first = account.area === null && picked;
    if (!unsaved && !first) {
      if (account.area && account.area !== word) set(parseArea(account.area), false);
      return;
    }
    if (saving.current === word) return;
    saving.current = word;
    void (async () => {
      for (const delay of [0, RETRY_MS]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (areaWord() !== word) break;
        try {
          await api("/api/me/city", { method: "PUT", json: { area: word } });
          if (areaWord() === word) {
            outdated.current = read.current;
            patch({ area: word, cityId: store.area.city });
            set(store.area, false);
          }
          break;
        } catch (err) {
          if (delay > 0) console.warn("Saving the cities failed:", err);
        }
      }
      if (saving.current === word) saving.current = null;
    })();
  }, [account, word, picked, unsaved, api, patch]);
}
