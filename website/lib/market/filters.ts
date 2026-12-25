// Explore's address: the search words and every filter are in it, so a page can be shared, kept or
// opened again, and Back undoes a filter. The parameters are the API's own (parseSearch).

export const FILTER_KEYS = ["category", "brand", "shop", "concern", "ingredient", "min", "max", "deal", "sim", "sort", "all"] as const;
export type ListKey = "brand" | "shop" | "concern" | "ingredient";

/** Quick price ceilings, in centimes, as in the app. */
export const PRICE_CEILINGS = [10_000, 20_000, 30_000, 50_000] as const;

/** Up to this many results, other products follow them (read on the server and in the page). */
export const FEW = 5;

export function toggled(params: URLSearchParams, key: ListKey, value: string) {
  const next = new URLSearchParams(params);
  const has = next.getAll(key).includes(value);
  const values = next.getAll(key).filter((entry) => entry !== value);
  next.delete(key);
  for (const entry of has ? values : [...values, value]) next.append(key, entry);
  return next;
}

export function withParam(params: URLSearchParams, patch: Record<string, string | null>) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  }
  return next;
}

export function cleared(params: URLSearchParams) {
  const next = new URLSearchParams();
  const q = params.get("q");
  if (q) next.set("q", q);
  return next;
}

export const filterCount = (params: URLSearchParams) =>
  FILTER_KEYS.reduce((total, key) => total + (key === "max" && params.has("min") ? 0 : params.getAll(key).length), 0);
