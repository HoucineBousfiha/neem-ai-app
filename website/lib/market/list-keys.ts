import { CATALOG, type WatchKey } from "@neem/shared/live/protocol";

/** A list follows its first products by name, and the catalog for the ones it doesn't hold yet. */
const MAX_LIST_WATCHED = 60;
export const listKeys = (products: readonly { slug: string }[]): WatchKey[] => [CATALOG, ...new Set(products.slice(0, MAX_LIST_WATCHED).map(({ slug }) => `product:${slug}` as const))];
