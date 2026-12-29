import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useApi } from "@/lib/api";
import { useLive, useWatch } from "@/lib/live";
import type { ListingCard, ShopSummary } from "@/lib/server/marketplace/catalog";
import type { MarketplaceHomeResponse } from "@/lib/server/routes/marketplace/home";
import type { MarketplaceProductResponse } from "@/lib/server/routes/marketplace/products/[slug]";
import type { MarketplaceShopsResponse } from "@/lib/server/routes/marketplace/shops";
import type { MarketplaceShopResponse } from "@/lib/server/routes/marketplace/shops/[slug]";
import { CATALOG, type LiveChange, type WatchKey } from "@/shared/live/protocol";
import { type MarketLocale, pickLocalized } from "@/shared/marketplace";

import { keepList, keptLists } from "./kept-lists";

export type { ListingCard, ShopSummary };
export type HomeFeed = MarketplaceHomeResponse;
export type ProductDetail = MarketplaceProductResponse;
export type ProductOffer = ProductDetail["offers"][number];
export type ShopDetail = MarketplaceShopResponse;

// Public catalog reads (Home, product pages). Answers are kept for the session by path, so going
// back to a page shows it at once; it is read again in the background each time it opens, and a pull
// to refresh waits for the fresh copy. The marketplace's lists stay on the phone for the next launch
// (kept-lists.ts).
const cache = new Map<string, unknown>();
const readAt = new Map<string, number>();
/** The answers as they came: the same words again are the same copy, so nothing is drawn again. */
const texts = new Map<string, string>();
for (const { path, at, text } of keptLists()) {
  try {
    cache.set(path, JSON.parse(text));
    texts.set(path, text);
    readAt.set(path, at);
  } catch {
    // Cut short while it was written: read as if it weren't there.
  }
}

/** Keeps an answer, dated from when it was asked for: one asked for earlier never replaces it. */
function keep(path: string, text: string, askedAt: number) {
  if ((readAt.get(path) ?? 0) > askedAt && cache.has(path)) return;
  if (texts.get(path) !== text) {
    cache.set(path, JSON.parse(text));
    texts.set(path, text);
  }
  readAt.set(path, askedAt);
  keepList(path, askedAt, text);
}

type Api = ReturnType<typeof useApi>;
/** The same public page asked for by two screens at once is one request. An account's never is: another may have signed in since. */
const asking = new Map<string, Promise<void>>();
/** Read this recently, a public page isn't asked for again because one more screen shows it. */
const JUST_READ_MS = 5000;

/** Reads a page for a screen that opens. An old copy may come first (`x-neem-kept`): it shows, and the page is read again. */
function read(api: Api, path: `/api/${string}`): Promise<void> {
  const open = path.startsWith("/api/marketplace/");
  if (open && cache.has(path) && Date.now() - (readAt.get(path) ?? 0) < JUST_READ_MS) return Promise.resolve();
  const going = open ? asking.get(path) : undefined;
  if (going) return going;
  const askedAt = Date.now();
  const reading = api(path, { headers: { "x-neem-kept": "ok" } }).then(async (response) => {
    keep(path, await response.text(), askedAt);
    if (response.headers.get("x-neem-kept") === "old") readSoon(api, path);
  });
  if (!open) return reading;
  asking.set(path, reading);
  const done = () => void asking.delete(path);
  reading.then(done, done);
  return reading;
}
/** Public pages are shared for a few seconds on their way here: one told of a change asks past that copy. Phones asking at the same moment still share theirs. */
const pastCaches = (path: `/api/${string}`): `/api/${string}` =>
  /^\/api\/marketplace\/(home|products|shops)\b/.test(path) ? `${path}${path.includes("?") ? "&" : "?"}fresh=${Math.floor(Date.now() / 1000)}` : path;
// Pages read again from outside (refreshCatalog): their open screens take the fresh copy.
const cacheListeners = new Set<(path: string) => void>();

/**
 * Reads these pages again now (those already opened this session) and shows the fresh copies on the
 * screens that have them open, e.g. after a change made elsewhere (an order moved). Resolves once
 * they show; a page that can't be read keeps its copy.
 */
export async function refreshCatalog(api: Api, paths: readonly `/api/${string}`[]) {
  await Promise.all(
    paths
      .filter((path) => cache.has(path))
      .map(async (path) => {
        try {
          const askedAt = Date.now();
          const response = await api(pastCaches(path), { headers: { "Cache-Control": "no-cache" } });
          keep(path, await response.text(), askedAt);
          cacheListeners.forEach((listener) => listener(path));
        } catch (err) {
          console.warn(`Reading ${path} again failed:`, err);
        }
      }),
  );
}

/** Home's sections, the products found and the shops: lists that change as the catalog does. */
const LISTS = /^\/api\/marketplace\/(home|search|shops)(\?|$)/;
/** A list follows its first products, so Home and Categories together stay under MAX_WATCHED. */
const MAX_LIST_WATCHED = 40;

function listKeys(data: unknown): WatchKey[] {
  const { cards, deals, popular, newest } = (data ?? {}) as Partial<Record<"cards" | "deals" | "popular" | "newest", ListingCard[]>>;
  const slugs = [cards, deals, popular, newest].flatMap((list) => list?.map((card) => card.slug) ?? []);
  // The catalog too: a product it doesn't hold yet may belong in it.
  return [CATALOG, ...[...new Set(slugs)].slice(0, MAX_LIST_WATCHED).map((slug) => `product:${slug}` as const)];
}

/** Explore's shops: each one's products, deals and rating, and the catalog for the ones it doesn't hold yet. */
const shopListKeys = (data: unknown): WatchKey[] => [CATALOG, ...((data as Partial<MarketplaceShopsResponse> | null)?.shops ?? []).slice(0, MAX_LIST_WATCHED).map((shop) => `storefront:${shop.slug}` as const)];

/** The public pages an open screen shows (a list of products, a product and the shops selling it, a shop, a guest's order): what the live server tells it about. */
function liveKeys(path: string | null, data: unknown): WatchKey[] {
  if (path && LISTS.test(path)) return path.startsWith("/api/marketplace/shops") ? shopListKeys(data) : listKeys(data);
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
  [/^\/api\/chats/, "me", "chats"],
  [/^\/api\/me\/to-try/, "me", "to_try"],
  [/^\/api\/routines\/ready/, "me", "orders"],
  [/^\/api\/routines\/ready/, "me", "routines"],
  [/^\/api\/my-shop\/chats/, "shop", "chats"],
  [/^\/api\/my-shop\/(orders|sales)/, "shop", "orders"],
  [/^\/api\/my-shop\/promotions/, "shop", "products"],
];
/** Not read again after a cut: what is suggested while typing is gone by then. */
const SUGGESTIONS = /^\/api\/marketplace\/search\/suggest/;

/** A change told by the live server is about what this path shows. */
function concerns(change: LiveChange | null, path: string, keys: readonly WatchKey[]) {
  if (change === null) return !SUGGESTIONS.test(path);
  // A guest's order hears only about the ones this device follows: its message names none.
  if (change.scope === "order") return keys.some((key) => key.startsWith("order:"));
  return keys.includes(`${change.scope}:${change.id}` as WatchKey) || LIVE_LISTS.some(([list, scope, what]) => scope === change.scope && what === change.what && list.test(path));
}

// Several screens may show the same page: it is read once for all of them.
const rereading = new Set<string>();
function readSoon(api: Api, path: `/api/${string}`) {
  if (rereading.has(path)) return;
  rereading.add(path);
  // Many phones show the same list: they don't all ask for it at the same instant.
  const wait = LISTS.test(path) ? 60 + Math.random() * 1000 : 60;
  setTimeout(() => {
    rereading.delete(path);
    void refreshCatalog(api, [path]);
  }, wait);
}

const RETURN_FRESH_MS = 30_000;
/**
 * A tab stays open behind the pages opened from it: coming back to it reads its lists again when their
 * copies are older than that (new products, ones gone, a promotion that began or ended). They show meanwhile.
 */
export function useFreshOnReturn(...paths: `/api/${string}`[]) {
  const api = useApi();
  const wanted = paths.join(" ");
  // Read at the moment of coming back, so changing a filter isn't one.
  const latest = useRef(wanted);
  useLayoutEffect(() => {
    latest.current = wanted;
  });
  useFocusEffect(
    useCallback(() => {
      const old = (latest.current.split(" ") as `/api/${string}`[]).filter((path) => Date.now() - (readAt.get(path) ?? Date.now()) > RETURN_FRESH_MS);
      if (old.length > 0) void refreshCatalog(api, old);
    }, [api]),
  );
}

/** Signed out: what was the account's or its shop's isn't kept for whoever signs in next. */
export function forgetPrivatePages() {
  for (const path of cache.keys()) if (!path.startsWith("/api/marketplace/")) {
    cache.delete(path);
    texts.delete(path);
  }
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

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    read(api, path)
      .then(() => {
        if (cancelled) return;
        setData((now) => (now?.path === path && now.value === cache.get(path) ? now : { path, value: cache.get(path) as T }));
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
  }, [path, api, attempt]);

  useEffect(() => {
    if (!path) return;
    const listener = (changed: string) => {
      if (changed === path) setData((now) => (now?.path === path && now.value === cache.get(path) ? now : { path, value: cache.get(path) as T }));
    };
    cacheListeners.add(listener);
    return () => {
      cacheListeners.delete(listener);
    };
  }, [path]);

  /** Pull to refresh: resolves once the fresh copy shows. */
  const refresh = useCallback(async () => {
    if (!path) return;
    const askedAt = Date.now();
    keep(path, await (await api(pastCaches(path))).text(), askedAt);
    setData({ path, value: cache.get(path) as T });
    setFailure(null);
  }, [path, api]);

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

const homePath = (city: string) => `/api/marketplace/home?${cityQuery(city)}` as const;
export function useHomeFeed(city: string) {
  useFreshOnReturn(homePath(city));
  return useCatalog<HomeFeed>(homePath(city));
}

/** The card tapped to open a product: its page starts with what the card showed while the rest is read. */
let opened: { card: ListingCard; photo: string | null } | null = null;
export function openProduct(card: ListingCard, photo: string | null) {
  opened = { card, photo };
  router.push(productHref(card.slug));
}
export const openedCard = (slug: string | undefined) => (opened?.card.slug === slug ? opened : null);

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
