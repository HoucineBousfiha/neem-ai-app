import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { useApi } from "@/lib/api";
import { aboutMe, useLive } from "@/lib/live";
import { readPreferences, writePreferences } from "@/lib/preferences";
import type { ListingCard, ShopSummary } from "@/lib/server/marketplace/catalog";
import { type HistoryKind, mergeAnswer, type Seen, unsent } from "@/lib/server/marketplace/visits";
import type { HistoryResponse } from "@/lib/server/routes/marketplace/history";

// Browsing history (PLAN.md 7.2): the products and shops opened, newest first, kept on the device
// for everyone. Signed in, they are also noted on the account, whose history (from all its devices)
// then shows. Home, Profile and search show the latest products; its page shows everything by day.

const MAX_HISTORY = 100;
/** How many the "Recently viewed" rows show. */
const MAX_RECENT = 20;

type Api = ReturnType<typeof useApi>;
type Visits = Record<HistoryKind, readonly Seen[]>;
let visits: Visits = readPreferences().browsingHistory ?? { products: [], shops: [] };
const listeners = new Set<() => void>();

const same = (a: readonly Seen[], b: readonly Seen[]) => a.length === b.length && a.every((visit, i) => visit.slug === b[i].slug && visit.at === b[i].at && visit.unsent === b[i].unsent);

function set(next: Visits) {
  if (same(next.products, visits.products) && same(next.shops, visits.shops)) return;
  visits = next;
  writePreferences({ browsingHistory: { products: [...next.products], shops: [...next.shops] } });
  listeners.forEach((listener) => listener());
}

const note = (kind: HistoryKind, slug: string) =>
  set({ ...visits, [kind]: [{ slug, at: Date.now(), unsent: true }, ...visits[kind].filter((visit) => visit.slug !== slug)].slice(0, MAX_HISTORY) });

/** Notes a product page that was opened. */
export const noteProductViewed = (slug: string) => note("products", slug);
/** Notes a shop page that was opened. */
export const noteShopViewed = (slug: string) => note("shops", slug);

/** Forgets the device's history (signing out: it was the account's). */
export const forgetHistory = () => set({ products: [], shops: [] });

// Clearing on the account finishes before the history is read again, and an answer asked for before
// clearing is dropped: either would bring back what was cleared.
let clearing: Promise<unknown> = Promise.resolve();
let clearings = 0;

/** Clears one kind of history: here at once, then on the account, with an alert if that fails. */
export function clearHistory(api: Api, kind: HistoryKind, signedIn: boolean) {
  const before = visits[kind];
  clearings++;
  set({ ...visits, [kind]: [] });
  alerts.success({ id: "history", title: i18n.t("market.history.clearedTitle") });
  if (!signedIn) return;
  clearing = api("/api/marketplace/history", { method: "DELETE", json: { kind } }).catch(() => {
    set({ ...visits, [kind]: before });
    alerts.error({
      id: "history",
      title: i18n.t("market.history.clearFailedTitle"),
      message: i18n.t("market.history.clearFailedBody"),
      action: { label: i18n.t("states.retry"), onPress: () => clearHistory(api, kind, signedIn) },
    });
  });
}

function useVisits() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => visits,
  );
}

type Answer = { key: string; cards: Map<string, ListingCard>; shops: Map<string, ShopSummary> };
let lastAnswer: Answer | null = null;

export type BrowsingHistory = {
  /** loading: nothing to show yet. error: nothing to show, and the request failed. */
  status: "loading" | "error" | "ready";
  /** Products that can be bought in the city, and shops still open, each with when it was opened. */
  products: { at: number; card: ListingCard }[];
  shops: { at: number; shop: ShopSummary }[];
  refresh: () => Promise<void>;
};

export function useBrowsingHistory(city: string, signedIn: boolean): BrowsingHistory {
  const api = useApi();
  const seen = useVisits();
  const empty = seen.products.length === 0 && seen.shops.length === 0;
  // Asked again when something new was opened, not each time the same page is.
  const key = [city, signedIn, seen.products.map((visit) => visit.slug), seen.shops.map((visit) => visit.slug)].join("|");
  const [answer, setAnswer] = useState(lastAnswer);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    // A guest who opened nothing yet needs no request.
    if (!signedIn && empty) return;
    await clearing;
    const asked = clearings;
    // Signed in, only what the account doesn't know yet is sent: the rest may have been cleared on another device.
    const sent = visits;
    const response = await api(`/api/marketplace/history?city=${encodeURIComponent(city)}`, { method: "POST", json: signedIn ? unsent(sent) : sent });
    const body = (await response.json()) as HistoryResponse;
    if (asked !== clearings) return;
    lastAnswer = { key, cards: new Map(body.cards.map((card) => [card.slug, card])), shops: new Map(body.shopCards.map((shop) => [shop.slug, shop])) };
    setAnswer(lastAnswer);
    setFailed(false);
    if (signedIn) set({ products: mergeAnswer(body.products, visits.products, sent.products), shops: mergeAnswer(body.shops, visits.shops, sent.shops) });
    // `key` covers the city, the account and what was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, api]);

  useEffect(() => {
    let cancelled = false;
    // The rows show the last answer, or none; the history page says it failed.
    Promise.resolve().then(load).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  useLive((change) => {
    if (aboutMe(change, "history")) void load().catch(() => {});
  });

  const products = seen.products.flatMap(({ slug, at }) => {
    const card = answer?.cards.get(slug);
    return card ? [{ at, card }] : [];
  });
  const shops = seen.shops.flatMap(({ slug, at }) => {
    const shop = answer?.shops.get(slug);
    return shop ? [{ at, shop }] : [];
  });
  const shown = products.length > 0 || shops.length > 0;
  const status = shown || (!signedIn && empty) ? "ready" : failed ? "error" : answer ? "ready" : "loading";
  return { status, products, shops, refresh: load };
}

/** The latest products opened that can be bought in the city ("Recently viewed"). */
export function useRecentCards(city: string, signedIn: boolean): ListingCard[] {
  return useBrowsingHistory(city, signedIn)
    .products.slice(0, MAX_RECENT)
    .map((visit) => visit.card);
}
