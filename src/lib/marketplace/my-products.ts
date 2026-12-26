import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { type Href, router } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import type { ProductPhoto } from "@/lib/free-simulation-draft";
import { ApiError, useApi } from "@/lib/api";
import { aboutShop, useLive } from "@/lib/live";
import type { MyListing } from "@/lib/server/marketplace/my-products";
import type { CatalogMatchesResponse } from "@/lib/server/routes/my-shop/catalog";
import type { CreateProductResponse, MyProductsResponse } from "@/lib/server/routes/my-shop/products";
import type { OfferDraftResponse } from "@/lib/server/routes/my-shop/products/[slug]";
import { uploadProductPhoto } from "@/lib/simulation-client";
import { type CleanOfferForm, listingState, type MarketLocale, type NewProductForm, type ShopStatus } from "@/shared/marketplace";
import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";

export type { MyListing };
export type OfferDraft = OfferDraftResponse;
export type CatalogMatches = CatalogMatchesResponse;

/** The page where the shop sets its offer on a product. */
export const offerHref = (slug: string) => ({ pathname: "/my-shop/products/[slug]", params: { slug } }) as unknown as Href;

type Api = ReturnType<typeof useApi>;

/** A listing as the seller sees it: the server's, plus where its background save stands. */
export type Listing = MyListing & {
  /** A photo on the device, until the product's own photos come back from the server. */
  localImage?: string;
  sync?: { status: "sending" } | { status: "failed"; offline: boolean } | { status: "exists"; slug: string };
};

// The shop's products (seller listing, PLAN.md 7.2), read once per account and shared by My shop and
// the listing screens. Saving is one tap (rule 6): the list shows the listing at once as it will be,
// and the save runs in the background, tried again once if no answer came.
type Store = {
  userId: string | null;
  products: { status: "loading" } | { status: "ready"; shopStatus: ShopStatus; listings: Listing[] } | { status: "error" };
};

let store: Store = { userId: null, products: { status: "loading" } };
/** The last offer sent per product, so reopening it while the save runs shows what was sent. */
const sentOffers = new Map<string, { form: CleanOfferForm; locale: MarketLocale }>();
const retries = new Map<string, () => void>();
const listeners = new Set<() => void>();
const set = (next: Partial<Store>) => {
  store = { ...store, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Changes the listings in place (no-op before they're read). */
function updateListings(change: (listings: Listing[]) => Listing[]) {
  if (store.products.status !== "ready") return;
  set({ products: { ...store.products, listings: change(store.products.listings) } });
}

let inflight: Promise<void> | null = null;

async function load(api: Api, userId: string) {
  inflight ??= (async () => {
    try {
      const body = (await (await api("/api/my-shop/products")).json()) as MyProductsResponse;
      if (store.userId !== userId) return;
      // Listings still being sent stay as the seller left them until their answer comes.
      const local = store.products.status === "ready" ? store.products.listings.filter((listing) => listing.sync) : [];
      const fresh = body.listings.filter((listing) => !local.some((mine) => mine.slug === listing.slug));
      set({ products: { status: "ready", shopStatus: body.shopStatus, listings: [...local, ...fresh] } });
    } catch {
      if (store.userId === userId && store.products.status !== "ready") set({ products: { status: "error" } });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** The shop's listings, read when the account changes; `reload` reads them again. */
export function useMyProducts() {
  const api = useApi();
  const { userId } = useAuth();
  const state = useSyncExternalStore(subscribe, () => store);

  useEffect(() => {
    if (!userId) {
      if (store.userId !== null) set({ userId: null, products: { status: "loading" } });
      return;
    }
    if (store.userId !== userId) {
      set({ userId, products: { status: "loading" } });
      void load(api, userId);
    }
  }, [api, userId]);

  const reload = useCallback(() => (userId ? load(api, userId) : Promise.resolve()), [api, userId]);
  // An order took stock, the price was changed on the website, Neem reviewed a product.
  useLive((change) => {
    if (aboutShop(change, "products", "shop")) void (inflight ? inflight.then(reload) : reload());
  });
  const signedIn = !!userId && state.userId === userId;
  return { products: signedIn ? state.products : ({ status: "loading" } as const), reload };
}

/** Runs a save now and once more if no answer came; a refusal is final. */
async function sendWithRetry(key: string, attempt: () => Promise<void>, onFailed: (offline: boolean) => void) {
  for (const delay of [0, 1500]) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      await attempt();
      retries.delete(key);
      return;
    } catch (err) {
      if (err instanceof ApiError || delay > 0) {
        if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "my-products" } });
        onFailed(err instanceof TypeError);
        return;
      }
    }
  }
}

const stateFor = (status: "live" | "paused", available: number, inReview: boolean): Listing["state"] =>
  listingState({
    productStatus: inReview ? "pending_review" : "published",
    offerStatus: status,
    shopApproved: store.products.status === "ready" && store.products.shopStatus === "approved",
    available,
  });

/**
 * Saves the shop's offer on a catalog product: the list shows it at once with its new price, stock
 * and state, and the save runs in the background. `product` is what the list shows of it.
 */
export function sendOffer(
  api: Api,
  input: { slug: string; form: CleanOfferForm; locale: MarketLocale; product: Pick<MyListing, "name" | "brand" | "imagePath" | "icon">; inReview: boolean },
) {
  const { slug, form, locale, product, inReview } = input;
  const available = form.variants.reduce((total, line) => total + line.stock, 0);
  const listing: Listing = {
    slug,
    ...product,
    state: stateFor(form.status, available, inReview),
    fromPrice: form.variants.length ? Math.min(...form.variants.map((line) => line.price)) : null,
    available,
    sizes: form.variants.length,
    reviewNote: null,
    promotion: store.products.status === "ready" ? (store.products.listings.find((item) => item.slug === slug)?.promotion ?? null) : null,
    sync: { status: "sending" },
  };
  updateListings((listings) => [listing, ...listings.filter((item) => item.slug !== slug)]);
  sentOffers.set(slug, { form, locale });

  const userId = store.userId;
  const mark = (sync: Listing["sync"]) => {
    if (store.userId === userId) updateListings((listings) => listings.map((item) => (item.slug === slug ? { ...item, sync } : item)));
  };
  const send = () => {
    mark({ status: "sending" });
    void sendWithRetry(
      slug,
      async () => {
        await api(`/api/my-shop/products/${encodeURIComponent(slug)}`, { method: "PUT", json: { ...form, variants: form.variants.map((line) => ({ ...line, sold: true })), locale } });
        mark(undefined);
        sentOffers.delete(slug);
      },
      (offline) => {
        mark({ status: "failed", offline });
        failedAlert(slug, "alerts.offerFailed", offline, product.name);
      },
    );
  };
  retries.set(slug, send);
  send();
}

// A new product's photos, sent once: the AI Product Studio reads them, then the product is sent with
// the same files. Kept per account, since a file belongs to the account that sent it.
const listingPhotos = new Map<string, Promise<string>>();

/** Uploads a new product's photo, or gives the file it already became; a failed upload can be tried again. */
export function uploadListingPhoto(api: Api, photo: ProductPhoto): Promise<string> {
  const key = `${store.userId}:${photo.uri}`;
  const sent = listingPhotos.get(key);
  if (sent) return sent;
  const sending = uploadProductPhoto(api, photo);
  listingPhotos.set(key, sending);
  sending.catch(() => listingPhotos.delete(key));
  return sending;
}

export type NewProductDraft = Omit<NewProductForm, "photos"> & { photos: ProductPhoto[] };

/**
 * Sends a new product for review: the list shows it at once "in review" with its first photo, and the
 * photos upload and the product is sent in the background. A product the catalog already has comes
 * back as "exists" with its slug, so the seller can sell that one instead.
 */
export function sendNewProduct(api: Api, input: { draft: NewProductDraft; brandLabel: string; icon: string | null; locale: MarketLocale }) {
  const { draft, brandLabel, icon, locale } = input;
  const key = `new:${Date.now().toString(36)}`;
  const available = draft.variants.reduce((total, line) => total + line.stock, 0);
  updateListings((listings) => [
    {
      slug: key,
      name: draft.name.trim(),
      brand: brandLabel,
      imagePath: null,
      localImage: draft.photos[0]?.uri,
      icon,
      state: "in_review",
      fromPrice: Math.min(...draft.variants.map((line) => line.price)),
      available,
      sizes: draft.variants.length,
      reviewNote: null,
      promotion: null,
      sync: { status: "sending" },
    },
    ...listings,
  ]);

  const userId = store.userId;
  const mark = (change: Partial<Listing>) => {
    if (store.userId === userId) updateListings((listings) => listings.map((item) => (item.slug === key ? { ...item, ...change } : item)));
  };
  const send = () => {
    mark({ sync: { status: "sending" } });
    void sendWithRetry(
      key,
      async () => {
        // Photos already sent (read by the AI, or on an earlier try) aren't sent again.
        const uploaded = await Promise.all(draft.photos.map((photo) => uploadListingPhoto(api, photo)));
        try {
          const response = await api("/api/my-shop/products", { method: "POST", json: { ...draft, photos: uploaded, locale } });
          const { slug } = (await response.json()) as CreateProductResponse;
          mark({ slug, sync: undefined });
          if (userId) void load(api, userId);
        } catch (err) {
          if (err instanceof ApiError && err.code === "product_exists" && typeof err.details.slug === "string") {
            const existing = err.details.slug;
            mark({ sync: { status: "exists", slug: existing } });
            alerts.info({
              id: key,
              title: i18n.t("alerts.productExists"),
              message: i18n.t("alerts.productExistsBody"),
              action: { label: i18n.t("alerts.view"), onPress: () => router.push(offerHref(existing)) },
            });
            return;
          }
          throw err;
        }
      },
      (offline) => {
        mark({ sync: { status: "failed", offline } });
        failedAlert(key, "alerts.productFailed", offline, draft.name.trim());
      },
    );
  };
  retries.set(key, send);
  send();
}

/** A save that didn't go through: said at once, wherever the seller is now, with Retry. */
function failedAlert(key: string, title: "alerts.offerFailed" | "alerts.productFailed", offline: boolean, name: string) {
  alerts.error({
    id: key,
    title: i18n.t(title),
    message: `${name} · ${i18n.t(offline ? "alerts.offlineBody" : "alerts.failedBody")}`,
    action: { label: i18n.t("alerts.retry"), onPress: () => retryListing(key) },
  });
}

/** Tries a listing's last save again (the same one: saving it twice changes nothing). */
export function retryListing(slug: string) {
  retries.get(slug)?.();
}

/** Drops a listing that never reached the server (a refused new product). */
export function dismissListing(slug: string) {
  retries.delete(slug);
  updateListings((listings) => listings.filter((item) => item.slug !== slug));
}

/**
 * A product with the shop's offer on it, read fresh each time the page opens (never from a cache, so
 * the form never starts from old prices). While a save of it is still on its way, the offer shows as
 * it was sent.
 */
export function useOfferDraft(slug: string | undefined) {
  const api = useApi();
  const [state, setState] = useState<{ slug: string; status: "ready"; draft: OfferDraft } | { slug: string; status: "error"; notFound: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    api(`/api/my-shop/products/${encodeURIComponent(slug)}`)
      .then((response) => response.json() as Promise<OfferDraft>)
      .then((draft) => {
        if (cancelled) return;
        const sent = sentOffers.get(slug);
        if (sent) {
          const { form, locale } = sent;
          const reserved = new Map(draft.offer?.variants.map((line) => [line.variantId, line.reserved]));
          draft = {
            ...draft,
            offer: {
              status: form.status,
              note: { ...(draft.offer?.note ?? {}), [locale]: form.note },
              variants: form.variants.map((line) => ({ ...line, reserved: reserved.get(line.variantId) ?? 0, active: true })),
              promotion: draft.offer?.promotion ?? null,
            },
          };
        }
        setState({ slug, status: "ready", draft });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ slug, status: "error", notFound: err instanceof ApiError && err.status === 404 });
      });
    return () => {
      cancelled = true;
    };
  }, [api, slug, attempt]);
  const current = state?.slug === slug ? state : null;
  return { state: current ?? ({ status: "loading" } as const), retry: () => setAttempt((n) => n + 1) };
}

/** "Is it one of these?": catalog products and brands like what the seller typed (debounced). */
export function useCatalogMatches(query: string) {
  const api = useApi();
  const [result, setResult] = useState<{ query: string; matches: CatalogMatches } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api(`/api/my-shop/catalog?q=${encodeURIComponent(q)}`)
        .then((response) => response.json() as Promise<CatalogMatches>)
        .then((matches) => {
          if (!cancelled) {
            setResult({ query: q, matches });
            setFailed(null);
          }
        })
        .catch(() => {
          if (!cancelled) setFailed(q);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [api, q]);
  if (q.length < 2) return { status: "idle" as const };
  if (result?.query === q) return { status: "ready" as const, matches: result.matches };
  if (failed === q) return { status: "error" as const };
  // While the new answer comes, the last one stays (no flicker as the seller types).
  return { status: "loading" as const, matches: result?.matches ?? null };
}
