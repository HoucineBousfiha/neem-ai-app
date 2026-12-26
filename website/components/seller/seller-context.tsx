"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { type Notice, Notices } from "@/components/market/notices";
import type { Category, City } from "@/lib/data/marketplace";
import { useLive } from "@/lib/live";
import { type Locale, localeHref } from "@/lib/i18n";
import { ApiError, type MyListing, type MyProductsResponse, type MyShop, type MyShopResponse, type OfferDraft, postInit } from "@/lib/seller/api";
import { type Photo, uploadOnce } from "@/lib/seller/photos";
import { type SellerStrings, translate } from "@/lib/seller/translate";
import { type CleanNewProductForm, type CleanOfferForm, listingState } from "@/neem/shared/marketplace/listing";
import { type CleanShopForm, statusAfterSave } from "@/neem/shared/marketplace/shop-form";

import { type Promotions, usePromotions } from "./promotions-data";

/** A call to the shop's API, already signed with the account's session. */
export type SellerApi = <T>(path: string, init?: RequestInit) => Promise<T>;

/** A listing as shown: one being saved, or whose save failed, says so. A new product's `key` stays its own until Neem gives it a page. */
export type Listing = MyListing & { photo?: string; sync?: { status: "sending" } | { status: "failed"; retry: () => void } | { status: "exists"; slug: string } };
type Products = { status: "loading" } | { status: "error" } | { status: "ready"; listings: Listing[] };

type Base = { locale: Locale; strings: SellerStrings; cities: City[]; categories: Category[] };
export type Say = (notice: Omit<Notice, "id"> & { id?: string }) => void;
type Data = {
  api: SellerApi;
  userId: string;
  shop: MyShop | null;
  setShop: (shop: MyShop | null) => void;
  saveShop: (form: CleanShopForm) => void;
  setDailyEmail: (on: boolean) => void;
  /** Sends a new shop again, when it never reached Neem. */
  unsent: (() => void) | null;
  products: Products;
  loadProducts: () => void;
  saveOffer: (draft: OfferDraft, form: CleanOfferForm) => void;
  sendProduct: (form: CleanNewProductForm, photos: Photo[], icon: string | null) => void;
  /** Takes a new product out of the list, once Neem turned out to have it. */
  dropListing: (slug: string) => void;
  promotions: Promotions;
  /** New orders to confirm, for the sidebar; null until read. */
  fresh: number | null;
  setFresh: (count: number) => void;
};

const BaseContext = createContext<(Base & { say: Say }) | null>(null);
const DataContext = createContext<Data | null>(null);

/** The page's language, its strings, the cities and categories (all picked on the server), and the notices. */
export function SellerProvider({ locale, strings, cities, categories, children }: Base & { children: React.ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const done = useCallback((id: string) => setNotices((all) => all.filter((notice) => notice.id !== id)), []);
  const say = useCallback<Say>((notice) => {
    const id = notice.id ?? crypto.randomUUID();
    setNotices((all) => [...all.filter((other) => other.id !== id), { ...notice, id }].slice(-3));
  }, []);
  const value = useMemo(() => ({ locale, strings, cities, categories, say }), [locale, strings, cities, categories, say]);
  return (
    <BaseContext.Provider value={value}>
      {children}
      <Notices notices={notices} onDone={done} dismiss={strings.web.dismiss} />
    </BaseContext.Provider>
  );
}

/** `t` over the app's strings, the website's own (`w`), the language, links in it, and `say` for how an action went. */
export function useSeller() {
  const value = useContext(BaseContext);
  if (!value) throw new Error("useSeller outside SellerProvider");
  const { locale, strings, cities, categories, say } = value;
  return useMemo(
    () => ({
      locale,
      cities,
      categories,
      say,
      w: strings.web,
      auth: strings.auth,
      t: (path: string, values?: Record<string, string | number>) => translate(strings, path, values),
      href: (path: string) => localeHref(locale, path),
      cityName: (id: string | null) => cities.find((city) => city.id === id)?.name ?? id ?? "",
    }),
    [locale, strings, cities, categories, say],
  );
}

/** The signed-in account's shop and what the sections share about it. */
export function useShopData() {
  const value = useContext(DataContext);
  if (!value) throw new Error("useShopData outside ShopData");
  return value;
}

const offline = (err: unknown) => !(err instanceof ApiError);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends in the background, once more when no answer came; a refusal won't change on a retry. */
export async function sendTwice<T>(attempt: () => Promise<T>): Promise<T> {
  try {
    return await attempt();
  } catch (err) {
    if (!offline(err)) throw err;
    await wait(1500);
    return attempt();
  }
}

/**
 * The shop and its products, kept while the sections change. Saves show at once and run behind
 * (rule 6): a failure says so, on the listing and in a notice, with Try again.
 */
export function ShopData({ api, userId, initial, children }: { api: SellerApi; userId: string; initial: MyShop | null; children: React.ReactNode }) {
  const { t, say, locale } = useSeller();
  const [shop, setShop] = useState(initial);
  const [unsent, setUnsent] = useState<(() => void) | null>(null);
  const [products, setProducts] = useState<Products>({ status: "loading" });
  const [fresh, setFresh] = useState<number | null>(null);

  const loadProducts = useCallback(() => {
    api<MyProductsResponse>("my-shop/products")
      .then(({ listings }) =>
        setProducts((now) => {
          // What is still being saved knows better than this read.
          const waiting = now.status === "ready" ? now.listings.filter((item) => item.sync) : [];
          return { status: "ready", listings: [...waiting, ...listings.filter((item) => !waiting.some((other) => other.slug === item.slug))] };
        }),
      )
      .catch(() => setProducts((now) => (now.status === "ready" ? now : { status: "error" })));
  }, [api]);

  // What the phone, someone else of the shop or Neem changed. A save on its way here is newer than any read.
  const saving = useRef(0);
  const readProducts = products.status !== "loading";
  useLive((change) => {
    const about = (what: string) => change === null || (change.scope === "shop" && change.what === what);
    if (readProducts && (about("products") || about("shop"))) loadProducts();
    if (!(about("shop") || about("team") || (change?.scope === "me" && change.what === "shop")) || unsent) return;
    api<MyShopResponse>("my-shop")
      .then((answer) => saving.current === 0 && setShop(answer.shop))
      .catch(() => {});
  });

  // Retries read the latest shop, whatever render they were made in.
  const approved = useRef(false);
  useEffect(() => {
    approved.current = shop?.status === "approved";
  }, [shop]);

  const failed = useCallback(
    (id: string, title: string, err: unknown, retry: () => void) =>
      say({ id, tone: "bad", title, body: t(offline(err) ? "alerts.offlineBody" : "alerts.failedBody"), action: { label: t("alerts.retry"), run: retry } }),
    [say, t],
  );

  const mark = useCallback((slug: string, change: Partial<Listing>) => {
    setProducts((now) => (now.status === "ready" ? { ...now, listings: now.listings.map((item) => (item.slug === slug ? { ...item, ...change } : item)) } : now));
  }, []);
  const putFirst = useCallback((listing: Listing) => {
    setProducts((now) => ({ status: "ready", listings: [listing, ...(now.status === "ready" ? now.listings.filter((item) => item.slug !== listing.slug) : [])] }));
  }, []);

  const dropListing = useCallback((slug: string) => {
    setProducts((now) => (now.status === "ready" ? { ...now, listings: now.listings.filter((item) => item.slug !== slug) } : now));
  }, []);

  const saveOffer = useCallback<Data["saveOffer"]>(
    ({ product, offer }, form) => {
      const held = (id: string) => offer?.variants.find((line) => line.variantId === id)?.reserved ?? 0;
      const available = form.variants.reduce((total, line) => total + line.stock - held(line.variantId), 0);
      const id = `offer:${product.slug}`;
      const send = () => {
        putFirst({
          slug: product.slug,
          name: product.name,
          brand: product.brand,
          imagePath: product.imagePath,
          icon: product.icon,
          state: listingState({ productStatus: product.status, offerStatus: form.status, shopApproved: approved.current, available }),
          fromPrice: Math.min(...form.variants.map((line) => line.price)),
          available,
          sizes: form.variants.length,
          reviewNote: null,
          promotion: offer?.promotion ?? null,
          sync: { status: "sending" },
        });
        say({ id, tone: "good", title: t("alerts.offerSaved"), body: product.name });
        sendTwice(() => api(`my-shop/products/${encodeURIComponent(product.slug)}`, postInit({ ...form, variants: form.variants.map((line) => ({ ...line, sold: true })), locale }, "PUT")))
          .then(() => mark(product.slug, { sync: undefined }))
          .catch((err: unknown) => {
            mark(product.slug, { sync: { status: "failed", retry: send } });
            failed(id, t("alerts.offerFailed"), err, send);
          });
      };
      send();
    },
    [api, failed, locale, mark, putFirst, say, t],
  );

  const sendProduct = useCallback<Data["sendProduct"]>(
    (form, photos, icon) => {
      const key = `new:${crypto.randomUUID()}`;
      const send = () => {
        putFirst({
          slug: key,
          name: form.name,
          brand: form.brandName,
          imagePath: null,
          photo: photos[0]?.url,
          icon,
          state: "in_review",
          fromPrice: Math.min(...form.variants.map((line) => line.price)),
          available: form.variants.reduce((total, line) => total + line.stock, 0),
          sizes: form.variants.length,
          reviewNote: null,
          promotion: null,
          sync: { status: "sending" },
        });
        say({ id: key, tone: "good", title: t("alerts.productSent"), body: t("alerts.productSentBody") });
        sendTwice(async () => {
          // Photos already sent (read by the AI, or on an earlier try) aren't sent again.
          const uploaded = await Promise.all(photos.map((photo) => uploadOnce(api, photo)));
          return api<{ slug: string }>("my-shop/products", postInit({ ...form, ingredients: form.ingredients.join(", "), benefits: form.benefits.join("\n"), photos: uploaded, locale }));
        })
          .then(({ slug }) => mark(key, { slug, sync: undefined }))
          .catch((err: unknown) => {
            const existing = err instanceof ApiError && err.code === "product_exists" ? err.body?.slug : null;
            if (typeof existing === "string") {
              mark(key, { sync: { status: "exists", slug: existing } });
              say({ id: key, tone: "info", title: t("alerts.productExists"), body: t("alerts.productExistsBody") });
              return;
            }
            mark(key, { sync: { status: "failed", retry: send } });
            failed(key, t("alerts.productFailed"), err, send);
          });
      };
      send();
    },
    [api, failed, locale, mark, putFirst, say, t],
  );

  const saveShop = useCallback<Data["saveShop"]>(
    (form) => {
      const before = shop;
      const status = statusAfterSave(before?.status ?? null) ?? "suspended";
      const resubmits = status === "pending" && before?.status !== "pending";
      const next: MyShop = {
        slug: before?.slug ?? "",
        name: form.name,
        cityId: form.cityId,
        phone: form.phone,
        whatsapp: form.whatsapp,
        instagram: form.instagram,
        bio: { ...before?.bio, [locale]: form.bio || undefined },
        status,
        reviewNote: resubmits ? null : (before?.reviewNote ?? null),
        verified: before?.verified ?? false,
        verification: before?.verification ?? { state: "none", note: null, submittedAt: null },
        returnPolicyAccepted: true,
        submittedAt: resubmits ? new Date().toISOString() : (before?.submittedAt ?? null),
        zones: form.zones,
        role: "owner",
        dailyEmail: before?.dailyEmail ?? null,
      };
      const send = () => {
        setShop(next);
        setUnsent(null);
        say(resubmits ? { id: "shop", tone: "good", title: t("alerts.shopSubmitted"), body: t("alerts.shopSubmittedBody") } : { id: "shop", tone: "good", title: t("alerts.shopSaved") });
        saving.current++;
        sendTwice(() => api<MyShopResponse>("my-shop", postInit({ ...form, locale }, "PUT")))
          .finally(() => saving.current--)
          .then((answer) => answer.shop && setShop(answer.shop))
          .catch((err: unknown) => {
            // An existing shop goes back to what buyers still see; a new one waits, with its way to send again.
            if (before) setShop(before);
            else setUnsent(() => send);
            failed("shop", t("alerts.shopFailed"), err, send);
          });
      };
      send();
    },
    [api, failed, locale, say, shop, t],
  );

  // One after the other, so the last choice is the one that stays.
  const emailSaves = useRef<Promise<unknown>>(Promise.resolve());
  const setDailyEmail = useCallback<Data["setDailyEmail"]>(
    (on) => {
      const send = () => {
        const show = (dailyEmail: boolean) => setShop((now) => now && { ...now, dailyEmail });
        show(on);
        saving.current++;
        emailSaves.current = emailSaves.current
          .then(() => sendTwice(() => api("my-shop/daily-email", postInit({ on }, "PUT"))))
          .catch((err: unknown) => {
            show(!on);
            failed("daily-email", t("alerts.dailyEmailFailed"), err, send);
          })
          .finally(() => saving.current--);
      };
      send();
    },
    [api, failed, t],
  );

  const promotions = usePromotions(api);

  const value = useMemo<Data>(
    () => ({ api, userId, shop, setShop, saveShop, setDailyEmail, unsent, products, loadProducts, saveOffer, sendProduct, dropListing, promotions, fresh, setFresh }),
    [api, userId, shop, saveShop, setDailyEmail, unsent, products, loadProducts, saveOffer, sendProduct, dropListing, promotions, fresh],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
