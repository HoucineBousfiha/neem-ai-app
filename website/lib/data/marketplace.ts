// Public marketplace reads for the website: the app's own queries (copied into neem/ by `npm run
// web:sync`, so prices, stock and what shows follow one set of rules) on the read-only connection,
// kept for a minute per Worker so popular pages don't ask the database on every visit. Carts,
// checkout and orders never read here: they go through the Expo API, which prices again each time.
import "server-only";

import { pickLocalized, type LocalizedText, type MarketLocale } from "@neem/marketplace";
import { homeSections, parseShopList, productDetail, shopDetail, shopList, shopsDeliveringTo } from "@neem/lib/server/marketplace/catalog";
import { productReviews } from "@neem/lib/server/marketplace/product-reviews";
import { cachedReading, looksNatural, normalizeQuery, parseSearch, runSearch, type SearchResult, understandWords } from "@neem/lib/server/marketplace/search-read";
import { parseArea } from "@neem/shared/marketplace/area";
import { asc, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";

import { FRESH_COOKIE } from "../market/fresh-cookie";

import { readDb, schema } from "./db";

const KEEP_MS = 60_000;
const MAX_KEPT = 300;
const kept = new Map<string, { at: number; value: unknown }>();

/** The value read less than a minute ago (and after `since`), or a fresh one. Values only: a Worker can't share a pending read between requests. */
async function keep<T>(key: string, read: () => Promise<T>, since = 0): Promise<T> {
  const found = kept.get(key);
  const at = Date.now();
  if (found && found.at > at - KEEP_MS && found.at >= since) return found.value as T;
  const value = await read();
  if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!);
  kept.set(key, { at, value });
  return value;
}

/** The browser's clock may be a little off the server's. */
const CLOCK_SLACK_MS = 5000;
/** From when this visitor needs the catalog: the live server just told their page it changed. */
const changedAt = cache(async () => {
  const told = Number((await cookies()).get(FRESH_COOKIE)?.value);
  return told > 0 ? Math.min(told + CLOCK_SLACK_MS, Date.now()) : 0;
});

type Meta = {
  cities: { id: string; names: LocalizedText; shops: number }[];
  categories: { id: string; parentId: string | null; names: LocalizedText; icon: string | null }[];
};

/** Active cities and categories, in the seeded order (as the app's GET marketplace/meta). */
const readMeta = cache(() =>
  keep<Meta>("meta", async () => {
    const { cities, categories } = schema;
    const [cityRows, categoryRows] = await Promise.all([
      readDb().select({ id: cities.id, names: cities.names, shops: shopsDeliveringTo }).from(cities).where(eq(cities.active, true)).orderBy(asc(cities.sortOrder)),
      readDb()
        .select({ id: categories.id, parentId: categories.parentId, names: categories.names, icon: categories.icon })
        .from(categories)
        .where(eq(categories.active, true))
        .orderBy(asc(categories.sortOrder)),
    ]);
    return { cities: cityRows, categories: categoryRows };
  }),
);

/** `shops`: how many deliver there with something to sell. */
export type City = { id: string; name: string; shops: number };
export type Category = { id: string; parentId: string | null; name: string; icon: string | null };

export async function listCities(locale: MarketLocale): Promise<City[]> {
  return (await readMeta()).cities.map((city) => ({ id: city.id, name: pickLocalized(city.names, locale), shops: city.shops }));
}

export async function listCategories(locale: MarketLocale): Promise<Category[]> {
  return (await readMeta()).categories.map((category) => ({ ...category, names: undefined, name: pickLocalized(category.names, locale) }));
}

// `area`: the visitor's cities in one word (`currentArea`), so React shares a read between the parts of a page.
export const readHome = cache(async (area: string) => keep(`home:${area}`, () => homeSections(parseArea(area)), await changedAt()));
// Once per page even when nothing is kept: the page and its metadata both ask.
// Only the delivery city changes a product's page.
export const readProduct = cache(async (slug: string, area: string) => keep(`product:${parseArea(area).city}:${slug}`, () => productDetail(slug, parseArea(area)), await changedAt()));
export const readShop = cache(async (slug: string) => keep(`shop:${slug}`, () => shopDetail(slug), await changedAt()));
/** Explore's shops for this address (`category`, `deal`, `verified`). */
export const readShops = cache(async (query: string, area: string) => {
  const filters = parseShopList(new URLSearchParams(query), parseArea(area));
  return keep(`shops:${JSON.stringify(filters)}`, () => shopList(filters), await changedAt());
});
export const readReviews = cache(async (slug: string) => keep(`reviews:${slug}`, () => productReviews(slug, null), await changedAt()));

export type WebSearch = SearchResult & {
  /** A sentence nobody searched yet: the page asks the API to read it (which keeps the reading), then shows it. */
  unread: boolean;
};

/**
 * Explore's results, as the app's API gives them. The website never calls the AI itself: a sentence
 * uses the reading kept from an earlier search, or what its words say, until the API reads the rest.
 */
export const readSearch = cache(async (query: string, area: string): Promise<WebSearch> => {
  const input = parseSearch(new URL(`http://site/?${query}`), parseArea(area));
  const normalized = normalizeQuery(input.q);
  if (!input.understand || normalized === "") return { ...(await runSearch(input, normalized, null)), unread: false };
  let plain = looksNatural(normalized) ? null : await runSearch(input, normalized, null);
  if (plain && plain.total + plain.elsewhere.length > 0) return { ...plain, unread: false };
  const kept = await cachedReading(normalized);
  const words = kept === undefined ? await understandWords(normalized) : null;
  const understood = kept ?? (words?.complete ? words.understood : null);
  if (understood) return { ...(await runSearch(input, normalized, understood)), unread: false };
  plain ??= await runSearch(input, normalized, null);
  const partly = plain.total + plain.elsewhere.length === 0 && words ? await runSearch(input, normalized, words.understood) : null;
  return { ...(partly ?? plain), unread: kept === undefined };
});

/** Slugs for the sitemap: published products someone sells, and approved shops. */
export async function listSlugs() {
  const [products, shops] = await Promise.all([
    readDb().execute<{ slug: string; updated_at: Date | string }>(sql`
      select p.slug, p.updated_at from catalog_products p
      where p.status = 'published' and exists (
        select 1 from offers o join shops s on s.id = o.shop_id and s.status = 'approved' and s.listings_hidden_at is null
        where o.product_id = p.id and o.status = 'live')
      order by p.created_at desc limit 5000`),
    readDb().execute<{ slug: string; updated_at: Date | string }>(sql`
      select slug, updated_at from shops where status = 'approved' and listings_hidden_at is null order by created_at desc limit 5000`),
  ]);
  return { products: products.rows, shops: shops.rows };
}
