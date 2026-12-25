import type { Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { useApi } from "@/lib/api";
import type { ListingCard, ShopSummary } from "@/lib/server/marketplace/catalog";
import type { MarketplaceHomeResponse } from "@/lib/server/routes/marketplace/home";
import type { MarketplaceProductResponse } from "@/lib/server/routes/marketplace/products/[slug]";
import type { MarketplaceShopResponse } from "@/lib/server/routes/marketplace/shops/[slug]";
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
          const response = await api(path);
          cache.set(path, await response.json());
          cacheListeners.forEach((listener) => listener(path));
        } catch (err) {
          console.warn(`Reading ${path} again failed:`, err);
        }
      }),
  );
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
