import { useEffect, useState, useSyncExternalStore } from "react";

import { useApi } from "@/lib/api";
import { readPreferences, writePreferences } from "@/lib/preferences";
import type { ListingCard } from "@/lib/server/marketplace/catalog";
import type { RecentResponse } from "@/lib/server/routes/marketplace/recent";

// Recently viewed products (PLAN.md 7.2): kept on the device for everyone, newest first. Signed in,
// they are also noted on the account, whose list (from all its devices) then shows on Home.

const MAX_RECENT = 20;

let slugs: readonly string[] = readPreferences().recentlyViewed ?? [];
const listeners = new Set<() => void>();

function set(next: readonly string[]) {
  if (next.length === slugs.length && next.every((slug, index) => slug === slugs[index])) return;
  slugs = next;
  writePreferences({ recentlyViewed: [...next] });
  listeners.forEach((listener) => listener());
}

/** Notes a product page that was opened. */
export function noteViewed(slug: string) {
  set([slug, ...slugs.filter((other) => other !== slug)].slice(0, MAX_RECENT));
}

/** Forgets the device's list (signing out: it was the account's). */
export function clearRecent() {
  set([]);
}

function useRecentSlugs() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => slugs,
  );
}

let lastCards: { key: string; cards: ListingCard[] } | null = null;

/** Cards for the recently viewed products that can be bought in the city (Home's row). */
export function useRecentCards(city: string, signedIn: boolean): ListingCard[] {
  const api = useApi();
  const recent = useRecentSlugs();
  const key = `${city}|${signedIn ? "member" : "guest"}|${recent.join(",")}`;
  const [shown, setShown] = useState(lastCards);

  useEffect(() => {
    // A guest with nothing viewed yet needs no request.
    if (!signedIn && recent.length === 0) return;
    let cancelled = false;
    api(`/api/marketplace/recent?city=${encodeURIComponent(city)}`, { method: "POST", json: { slugs: recent } })
      .then(async (response) => {
        const body = (await response.json()) as RecentResponse;
        if (cancelled) return;
        lastCards = { key, cards: body.cards };
        setShown(lastCards);
        // Signed in, the account's list also has what its other devices viewed.
        if (signedIn) set(body.slugs);
      })
      .catch(() => {
        // Home shows the row from the last answer, or none.
      });
    return () => {
      cancelled = true;
    };
    // `key` covers the city, the account and the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, api]);

  if (!signedIn && recent.length === 0) return [];
  // While a new answer comes, the last one shows, without products no longer in the list.
  return (shown?.cards ?? []).filter((card) => recent.includes(card.slug));
}
