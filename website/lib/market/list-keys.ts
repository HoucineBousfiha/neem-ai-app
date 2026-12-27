import { CATALOG, type WatchKey } from "@neem/shared/live/protocol";

const MAX_LIST_WATCHED = 60;
/** A list follows its first products by name, and the catalog for the ones it doesn't hold yet. */
export const listKeys = (products: readonly { slug: string }[]): WatchKey[] => [CATALOG, ...new Set(products.slice(0, MAX_LIST_WATCHED).map(({ slug }) => `product:${slug}` as const))];
/** Explore's shops: each one's products, deals and rating, and the catalog. */
export const shopKeys = (shops: readonly { slug: string }[]): WatchKey[] => [CATALOG, ...shops.slice(0, MAX_LIST_WATCHED).map(({ slug }) => `storefront:${slug}` as const)];
