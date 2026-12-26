import type { Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { useApi } from "@/lib/api";
import { useLive, useWatch } from "@/lib/live";
import type { ListingCard, ShopSummary } from "@/lib/server/marketplace/catalog";
import type { MarketplaceHomeResponse } from "@/lib/server/routes/marketplace/home";
import type { MarketplaceProductResponse } from "@/lib/server/routes/marketplace/products/[slug]";
import type { MarketplaceShopResponse } from "@/lib/server/routes/marketplace/shops/[slug]";
import type { LiveChange, WatchKey } from "@/shared/live/protocol";
import { type MarketLocale, pickLocalized } from "@/shared/marketplace";

export type { ListingCard, ShopSummary };
export type HomeFeed = MarketplaceHomeResponse;
export type ProductDetail = MarketplaceProductResponse;
export type ProductOffer = ProductDetail["offers"][number];
export type ShopDetail = MarketplaceShopResponse;

// Public catalog reads (Home, product pages). Answers are kept for the session by path, so going
// back to a page shows it at once; it is read again in the background each time it opens, and a pull
// to refresh waits for the fresh copy.
const cache = new Map<string, unknown>();
// Pages read again from outside (refreshCatalog): their open screens take the fresh copy.
const cacheListeners = new Set<(path: string) => void>();

/**
 * Reads these pages again now (those already opened this session) and shows the fresh copies on the
 * screens that have them open, e.g. after a change made elsewhere (an order moved). Resolves once
 * they show; a page that can't be read keeps its copy.
 */
export async function refreshCatalog(api: ReturnType<typeof useApi>, paths: readonly `/api/${string}`[]) {
  await Promise.all(
    paths
      .filter((path) => cache.has(path))
      .map(async (path) => {
        try {
          const response = await api(path, { headers: { "Cache-Control": "no-cache" } });
          cache.set(path, await response.json());
          cacheListeners.forEach((listener) => listener(path));
        } catch (err) {
          console.warn(`Reading ${path} again failed:`, err);
        }
      }),
  );
}

/** The public pages an open screen shows (a product and the shops selling it, a shop, a guest's order): what the live server tells it about. */
function liveKeys(path: string | null, data: unknown): WatchKey[] {
  const [, kind, id] = path?.match(/^\/api\/marketplace\/(products|shops|orders)\/([^/?]+)/) ?? [];
  if (!kind || !id) return [];
  if (kind === "orders") return [`order:${id}`];
  if (kind === "shops") return [`storefront:${id}`];
  const offers = (data as Partial<ProductDetail> | null)?.offers ?? [];
  return [`product:${id}`, ...offers.map((offer) => `storefront:${offer.shop.slug}` as const)];
}

/** The account's and the shop's own lists, by what they are about. */
const LIVE_LISTS: [path: RegExp, scope: LiveChange["scope"], what: string][] = [
  [/^\/api\/orders\//, "me", "orders"],
  [/^\/api\/favorites/, "me", "favorites"],
  [/^\/api\/follows/, "me", "follows"],
  [/^\/api\/my-shop\/(orders|sales)/, "shop", "orders"],
  [/^\/api\/my-shop\/promotions/, "shop", "products"],
];
/** Not read again after a cut: a search shows what it found when it was asked. */
const SEARCHES = /^\/api\/marketplace\/search/;

/** A change told by the live server is about what this path shows. */
function concerns(change: LiveChange | null, path: string, keys: readonly WatchKey[]) {
  if (change === null) return !SEARCHES.test(path);
  // A guest's order hears only about the ones this device follows: its message names none.
  if (change.scope === "order") return keys.some((key) => key.startsWith("order:"));
  return keys.includes(`${change.scope}:${change.id}` as WatchKey) || LIVE_LISTS.some(([list, scope, what]) => scope === change.scope && what === change.what && list.test(path));
}

// Several screens may show the same page: it is read once for all of them.
const rereading = new Set<string>();
function readSoon(api: ReturnType<typeof useApi>, path: `/api/${string}`) {
  if (rereading.has(path)) return;
  rereading.add(path);
  setTimeout(() => {
    rereading.delete(path);
    void refreshCatalog(api, [path]);
  }, 60);
}

/** Signed out: what was the account's or its shop's isn't kept for whoever signs in next. */
export function forgetPrivatePages() {
  for (const path of cache.keys()) if (!path.startsWith("/api/marketplace/")) cache.delete(path);
}

export type CatalogState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; notFound: boolean; retry: () => void };

/** Reads `path` (e.g. "/api/marketplace/home?city=rabat"); null reads nothing. */
export function useCatalog<T>(path: `/api/${string}` | null) {
  const api = useApi();
  const [data, setData] = useState<{ path: string; value: T } | null>(() => (path && cache.has(path) ? { path, value: cache.get(path) as T } : null));
  const [failure, setFailure] = useState<{ path: string; notFound: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(
    async (target: `/api/${string}`) => {
      const response = await api(target);
      const value = (await response.json()) as T;
      cache.set(target, value);
      return value;
    },
    [api],
  );

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    load(path)
      .then((value) => {
        if (cancelled) return;
        setData({ path, value });
        setFailure(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = (err as { status?: number }).status;
        if (status !== 404) console.warn(`Loading ${path} failed:`, err);
        setFailure({ path, notFound: status === 404 });
      });
    return () => {
      cancelled = true;
    };
  }, [path, load, attempt]);

  useEffect(() => {
    if (!path) return;
    const listener = (changed: string) => {
      if (changed === path) setData({ path, value: cache.get(path) as T });
    };
    cacheListeners.add(listener);
    return () => {
      cacheListeners.delete(listener);
    };
  }, [path]);

  /** Pull to refresh: resolves once the fresh copy shows. */
  const refresh = useCallback(async () => {
    if (!path) return;
    const value = await load(path);
    setData({ path, value });
    setFailure(null);
  }, [path, load]);

  // A copy for this path (fresh or kept) shows even while it is read again.
  const shown = data?.path === path ? data.value : path && cache.has(path) ? (cache.get(path) as T) : null;
  const keys = liveKeys(path, shown);
  useWatch(keys);
  useLive((change) => {
    if (path && concerns(change, path, keys)) readSoon(api, path);
  });

  let state: CatalogState<T>;
  if (shown !== null) state = { status: "ready", data: shown };
  else if (failure?.path === path) state = { status: "error", notFound: failure.notFound, retry: () => setAttempt((n) => n + 1) };
  else state = { status: "loading" };
  return { state, refresh };
}

const cityQuery = (city: string) => `city=${encodeURIComponent(city)}`;

export const useHomeFeed = (city: string) => useCatalog<HomeFeed>(`/api/marketplace/home?${cityQuery(city)}`);

export const useProduct = (slug: string | undefined, city: string) =>
  useCatalog<ProductDetail>(slug ? `/api/marketplace/products/${encodeURIComponent(slug)}?${cityQuery(city)}` : null);

export const useShop = (slug: string | undefined) => useCatalog<ShopDetail>(slug ? `/api/marketplace/shops/${encodeURIComponent(slug)}` : null);

/** Two letters for a shop without a logo: "SkinLab Beauty" → "SB", "DermaCare" → "D". */
export function shopInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => [...word][0] ?? "")
    .join("")
    .toUpperCase();
}

/** What a shop's card (src/components/market/shop-card.tsx) shows, in the app's language. */
export const shopCardData = (shop: ShopSummary, locale: MarketLocale) => ({
  name: shop.name,
  initials: shopInitials(shop.name),
  rating: shop.ratingAvg !== null ? shop.ratingAvg / 100 : null,
  products: shop.productCount,
  city: shop.city ? pickLocalized(shop.city, locale) : "",
  verified: shop.verified,
});

/** The product page of a listing. (Cast: typed routes list /product/[slug] once the dev server regenerates them.) */
export const productHref = (slug: string) => ({ pathname: "/product/[slug]", params: { slug } }) as unknown as Href;

/** A shop's page. (Cast: as for productHref.) */
export const shopHref = (slug: string) => ({ pathname: "/shop/[slug]", params: { slug } }) as unknown as Href;
