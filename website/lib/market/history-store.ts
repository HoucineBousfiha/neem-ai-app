"use client";

import type { ListingCard, ShopSummary } from "@neem/lib/server/marketplace/catalog";
import { type HistoryKind, MAX_HISTORY, mergeAnswer, type Seen, unsent, type Visit } from "@neem/lib/server/marketplace/visits";
import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { asGuest, type GetToken, marketFetch } from "./api";
import { accountFetch, setOwner } from "./resource";
import { onStored, readStored, writeStored } from "./storage";

// Browsing history (PLAN.md 7.2), as the app keeps it: the products and shops opened, newest first,
// in this browser for everyone. Signed in, they join the account's, which then shows everywhere.

type Visits = Record<HistoryKind, readonly Seen[]>;
type Answer = { products: Visit[]; shops: Visit[]; cards: ListingCard[]; shopCards: ShopSummary[] };
type Shown = { key: string; cards: Map<string, ListingCard>; shops: Map<string, ShopSummary> };

const EMPTY: Visits = { products: [], shops: [] };
let visits: Visits | null = null;
let answer: Shown | null = null;
const listeners = new Set<() => void>();
const now = () => (visits ??= readStored<Visits>("history") ?? EMPTY);
const same = (a: readonly Seen[], b: readonly Seen[]) => a.length === b.length && a.every((visit, i) => visit.slug === b[i]!.slug && visit.at === b[i]!.at && visit.unsent === b[i]!.unsent);

function set(next: Visits) {
  const before = now();
  if (same(next.products, before.products) && same(next.shops, before.shops)) return;
  visits = next;
  writeStored("history", next);
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const stop = onStored("history", () => {
    visits = null;
    listener();
  });
  return () => {
    listeners.delete(listener);
    stop();
  };
}

export const noteVisit = (kind: HistoryKind, slug: string) => set({ ...now(), [kind]: [{ slug, at: Date.now(), unsent: true }, ...now()[kind].filter((visit) => visit.slug !== slug)].slice(0, MAX_HISTORY) });
/** Signing out: it was the account's. */
export const forgetHistory = () => set(EMPTY);

// Clearing on the account finishes before the history is read again, and an answer asked for before
// clearing is dropped: either would bring back what was cleared.
let clearing: Promise<unknown> = Promise.resolve();
let clearings = 0;

/** Clears one kind: here at once, then on the account. False when the account kept it (it is back). */
export async function clearHistory(kind: HistoryKind, signedIn: boolean): Promise<boolean> {
  const before = now()[kind];
  clearings++;
  set({ ...now(), [kind]: [] });
  if (!signedIn) return true;
  const sent = accountFetch("marketplace/history", { method: "DELETE", json: { kind } }).then(
    () => true,
    () => false,
  );
  clearing = sent;
  if (await sent) return true;
  set({ ...now(), [kind]: before });
  return false;
}

/** Tells the account what was opened here, when no history on the page does. One that fails goes with the next. */
export async function sendVisits(userId: string, getToken: GetToken) {
  const sent = now();
  const news = unsent(sent);
  if (news.products.length + news.shops.length === 0) return;
  await clearing;
  const asked = clearings;
  setOwner(userId, getToken);
  try {
    const body = await accountFetch<Answer>("marketplace/history", { method: "POST", json: news });
    if (asked === clearings) set({ products: mergeAnswer(body.products, now().products, sent.products), shops: mergeAnswer(body.shops, now().shops, sent.shops) });
  } catch {
    // Still marked unsent.
  }
}

const reloads = new Set<() => void>();
/** The account's history changed elsewhere. */
export const refreshHistory = () => reloads.forEach((reload) => reload());

export type BrowsingHistory = {
  status: "loading" | "error" | "ready";
  products: { at: number; card: ListingCard }[];
  shops: { at: number; shop: ShopSummary }[];
  refresh: () => Promise<void>;
};

/** `on` false: nothing is asked (a menu still closed). */
export function useBrowsingHistory(city: string, on = true): BrowsingHistory {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const seen = useSyncExternalStore(subscribe, now, () => EMPTY);
  const empty = seen.products.length === 0 && seen.shops.length === 0;
  // Asked again when something new was opened, not each time the same page is.
  const key = [city, userId, seen.products.map((visit) => visit.slug), seen.shops.map((visit) => visit.slug)].join("|");
  const [shown, setShown] = useState(answer);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    // A guest who opened nothing yet needs no request.
    if (!on || !isLoaded || (!isSignedIn && empty)) return;
    await clearing;
    const asked = clearings;
    if (isSignedIn && userId) setOwner(userId, getToken);
    const path = `marketplace/history?city=${encodeURIComponent(city)}`;
    // Signed in, only what the account doesn't know yet is sent: the rest may have been cleared on another device.
    const sent = now();
    const body = isSignedIn ? await accountFetch<Answer>(path, { method: "POST", json: unsent(sent) }) : await marketFetch<Answer>(path, asGuest, { method: "POST", json: sent });
    if (asked !== clearings) return;
    answer = { key, cards: new Map(body.cards.map((card) => [card.slug, card])), shops: new Map(body.shopCards.map((shop) => [shop.slug, shop])) };
    setShown(answer);
    setFailed(false);
    if (isSignedIn) set({ products: mergeAnswer(body.products, now().products, sent.products), shops: mergeAnswer(body.shops, now().shops, sent.shops) });
    // `key` covers the city, the account and what was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, on, isLoaded]);

  useEffect(() => {
    let stopped = false;
    const run = () =>
      void Promise.resolve()
        .then(load)
        .catch(() => {
          if (!stopped) setFailed(true);
        });
    run();
    reloads.add(run);
    return () => {
      stopped = true;
      reloads.delete(run);
    };
  }, [load]);

  const products = seen.products.flatMap(({ slug, at }) => {
    const card = shown?.cards.get(slug);
    return card ? [{ at, card }] : [];
  });
  const shops = seen.shops.flatMap(({ slug, at }) => {
    const shop = shown?.shops.get(slug);
    return shop ? [{ at, shop }] : [];
  });
  const status = products.length > 0 || shops.length > 0 || (isLoaded && !isSignedIn && empty) ? "ready" : failed ? "error" : shown && isLoaded ? "ready" : "loading";
  return { status, products, shops, refresh: load };
}
