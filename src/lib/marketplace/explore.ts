import { router } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";

import { readPreferences, writePreferences } from "@/lib/preferences";
import type { SearchFacets, SearchSort, SearchSuggestions, Understood } from "@/lib/server/marketplace/search";
import type { MarketplaceSearchResponse } from "@/lib/server/routes/marketplace/search";
import type { MarketplaceShopsResponse } from "@/lib/server/routes/marketplace/shops";

import { type CatalogState, useCatalog, useFreshOnReturn } from "./catalog";

export type { SearchFacets, SearchSort, SearchSuggestions, Understood };
export type SearchResults = MarketplaceSearchResponse;

// Explore's search (PLAN.md 7.2): the words, filters and sort live here, outside the screen, so
// they are kept while the buyer opens products, simulates and comes back. Home's search, categories
// and brands open Explore with theirs set.

export type ExploreFilters = {
  category: string | null;
  brands: string[];
  shops: string[];
  concerns: string[];
  ingredients: string[];
  /** Centimes. */
  minPrice: number | null;
  maxPrice: number | null;
  /** Only products on sale. */
  deals: boolean;
  /** Only products Neem can simulate. */
  simulatable: boolean;
};

export type ExploreState = {
  /** What the page lists while no words are searched: words always look for products. */
  show: "products" | "shops";
  /** Only verified shops, in the shops list. */
  verifiedShops: boolean;
  text: string;
  /** The buyer pressed Search: the AI may read the words (not while they type). */
  submitted: boolean;
  /** "Search the exact words": no AI reading. */
  exact: boolean;
  filters: ExploreFilters;
  sort: SearchSort;
  /** Every city's shops, not only those delivering to the buyer's. */
  allCities: boolean;
};

export const NO_FILTERS: ExploreFilters = {
  category: null,
  brands: [],
  shops: [],
  concerns: [],
  ingredients: [],
  minPrice: null,
  maxPrice: null,
  deals: false,
  simulatable: false,
};
const INITIAL: ExploreState = { show: "products", verifiedShops: false, text: "", submitted: false, exact: false, filters: NO_FILTERS, sort: "relevance", allCities: false };

let state = INITIAL;
const listeners = new Set<() => void>();
function set(patch: Partial<ExploreState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function useExplore(): ExploreState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
  );
}

export const setSearchText = (text: string) => set({ text, submitted: false, exact: false });
export function submitSearch() {
  rememberSearch(state.text);
  set({ submitted: state.text.trim() !== "", exact: false });
}
/** Searches for these words at once (a recent or trending search, or what was said). */
export function searchFor(text: string) {
  const words = text.replace(/\s+/g, " ").trim().slice(0, 120);
  rememberSearch(words);
  set({ text: words, submitted: words !== "", exact: false });
}
export const searchExactWords = () => set({ exact: true });
/** Products or shops, in the same category. */
export const setShow = (show: ExploreState["show"]) => set({ show });
export const setVerifiedShops = (verifiedShops: boolean) => set({ verifiedShops });
/** The shops list's Clear all: the category stays, it is where the buyer is. */
export const clearShopFilters = () => set({ verifiedShops: false, allCities: false, filters: { ...state.filters, deals: false } });
export const setSort = (sort: SearchSort) => set({ sort });
export const setAllCities = (allCities: boolean) => set({ allCities });
export const setFilters = (patch: Partial<ExploreFilters>) => set({ filters: { ...state.filters, ...patch } });
export const clearFilters = () => set({ filters: NO_FILTERS, sort: "relevance", allCities: false });
/** The search as it was when the search page opened, put back if the buyer goes back without searching. */
let kept: ExploreState = INITIAL;
/** The search page opens: from the words already searched, or on a fresh search (no words, no filters). */
export function keepExplore(withWords: boolean) {
  kept = state;
  if (!withWords) set(INITIAL);
}
export const restoreExplore = () => set(kept);
/** Shows Categories, where results show: the tab, closing the pages opened over the tabs. */
export const showExplore = () => (router.canDismiss() ? router.dismissTo("/explore") : router.navigate("/explore"));
/** Explore's Clear all: the search words and every filter go. */
export const clearExplore = () => set(INITIAL);

type ListKey = "brands" | "shops" | "concerns" | "ingredients";
/** Adds or takes off one choice of a filter that holds several (brands, shops, concerns, ingredients). */
export function toggleFilter(key: ListKey, value: string) {
  const current = state.filters[key];
  setFilters({ [key]: current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value] });
}

/** How many filters are set (the Filters button's badge). */
export const filterCount = (explore: ExploreState) =>
  (explore.filters.category ? 1 : 0) +
  explore.filters.brands.length +
  explore.filters.shops.length +
  explore.filters.concerns.length +
  explore.filters.ingredients.length +
  (explore.filters.minPrice !== null || explore.filters.maxPrice !== null ? 1 : 0) +
  (explore.filters.deals ? 1 : 0) +
  (explore.filters.simulatable ? 1 : 0) +
  (explore.sort !== "relevance" ? 1 : 0) +
  (explore.allCities ? 1 : 0);

/** Opens Explore from elsewhere (Home) with a fresh search: a category, a brand or a sort, or its shops. */
export function openExplore(start: { shops?: boolean; category?: string; brand?: string; deals?: boolean; simulatable?: boolean; sort?: SearchSort } = {}) {
  set({
    ...INITIAL,
    show: start.shops ? "shops" : "products",
    sort: start.sort ?? "relevance",
    filters: { ...NO_FILTERS, category: start.category ?? null, brands: start.brand ? [start.brand] : [], deals: start.deals ?? false, simulatable: start.simulatable ?? false },
  });
  showExplore();
}

/** The price ceilings offered as quick choices, in centimes (100, 200, 300 and 500 MAD). */
export const PRICE_CEILINGS = [10_000, 20_000, 30_000, 50_000] as const;

// Brand and shop names by slug, as results bring them, so a chosen brand keeps its name on its chip
// even when the current results no longer list it.
const names = new Map<string, string>();
export const nameFor = (slug: string) => names.get(slug) ?? slug;
function rememberNames(facets: SearchFacets) {
  for (const entry of [...facets.brands, ...facets.shops]) names.set(entry.slug, entry.name);
}

/**
 * A search from a link (`neemaiapp://explore?q=serum&category=serums&sort=newest`, from the website or
 * a notification): starts a fresh search with what the link names, sent as if the buyer pressed Search.
 */
export function applyExploreLink(link: { show?: string; q?: string; category?: string; brand?: string; concern?: string; sort?: string }) {
  const sort = (["relevance", "nearby", "price_asc", "price_desc", "newest"] as const).find((value) => value === link.sort) ?? "relevance";
  const text = (link.q ?? "").slice(0, 120);
  set({
    ...INITIAL,
    show: link.show === "shops" ? "shops" : "products",
    text,
    submitted: text.trim() !== "",
    sort,
    filters: { ...NO_FILTERS, category: link.category ?? null, brands: link.brand ? [link.brand] : [], concerns: link.concern ? [link.concern] : [] },
  });
}

const TYPING_DELAY_MS = 300;

function searchPath(explore: ExploreState, text: string, city: string): `/api/${string}` {
  const params = new URLSearchParams();
  const words = text.trim();
  if (words) params.set("q", words);
  const { filters } = explore;
  if (filters.category) params.set("category", filters.category);
  filters.brands.forEach((value) => params.append("brand", value));
  filters.shops.forEach((value) => params.append("shop", value));
  filters.concerns.forEach((value) => params.append("concern", value));
  filters.ingredients.forEach((value) => params.append("ingredient", value));
  if (filters.minPrice !== null) params.set("min", String(filters.minPrice));
  if (filters.maxPrice !== null) params.set("max", String(filters.maxPrice));
  if (filters.deals) params.set("deal", "1");
  if (filters.simulatable) params.set("sim", "1");
  if (explore.sort !== "relevance") params.set("sort", explore.sort);
  if (!explore.allCities) params.set("city", city);
  // The AI reads a search only once it's sent, and not when the buyer asked for the exact words.
  if (!explore.submitted || explore.exact) params.set("ai", "0");
  return `/api/marketplace/search?${params.toString()}`;
}

/**
 * The results for the current search, read again as it changes (the words once typing pauses).
 * While a new answer comes, the last one stays on screen (`stale`), so the grid doesn't flash.
 * Not `active` (the page lists shops): nothing is read.
 */
export function useSearchResults(explore: ExploreState, city: string, active = true): { state: CatalogState<SearchResults>; stale: boolean; refresh: () => Promise<void> } {
  // Typing waits for a pause; a sent search (or a cleared field) goes at once.
  const [paused, setPaused] = useState(explore.text);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(explore.text), TYPING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [explore.text]);
  const typed = explore.submitted || explore.text === "" ? explore.text : paused;

  const path = active ? searchPath(explore, typed, city) : null;
  useFreshOnReturn(...(path ? [path] : []));
  const { state: current, refresh } = useCatalog<SearchResults>(path);
  const ready = current.status === "ready" ? current.data : null;
  useEffect(() => {
    if (!ready) return;
    rememberNames(ready.facets);
    if (ready.understood?.brand) names.set(ready.understood.brand.slug, ready.understood.brand.name);
  }, [ready]);
  // The last answer shown (React's "store information from previous renders" pattern).
  const [last, setLast] = useState<SearchResults | null>(null);
  if (current.status === "ready" && current.data !== last) setLast(current.data);
  if (current.status === "loading" && last) return { state: { status: "ready", data: last }, stale: true, refresh };
  return { state: current, stale: false, refresh };
}

export type ShopResults = MarketplaceShopsResponse;

/** The shops for the category and the filters on, best first (`stale` as in useSearchResults). Not `active`: nothing is read. */
export function useShopResults(explore: ExploreState, city: string, active: boolean): { state: CatalogState<ShopResults>; stale: boolean; refresh: () => Promise<void> } {
  const params = new URLSearchParams();
  if (explore.filters.category) params.set("category", explore.filters.category);
  if (explore.filters.deals) params.set("deal", "1");
  if (explore.verifiedShops) params.set("verified", "1");
  if (!explore.allCities) params.set("city", city);
  const query = params.toString();
  const path = active ? (`/api/marketplace/shops${query ? `?${query}` : ""}` as const) : null;
  useFreshOnReturn(...(path ? [path] : []));
  const { state: current, refresh } = useCatalog<ShopResults>(path);
  const [last, setLast] = useState<ShopResults | null>(null);
  if (current.status === "ready" && current.data !== last) setLast(current.data);
  if (current.status === "loading" && last) return { state: { status: "ready", data: last }, stale: true, refresh };
  return { state: current, stale: false, refresh };
}

// The searches this device sent last (newest first), offered again when the field is empty.
const MAX_RECENT_SEARCHES = 8;
let recent: string[] = readPreferences().recentSearches ?? [];
const recentListeners = new Set<() => void>();
function setRecent(next: string[]) {
  recent = next;
  writePreferences({ recentSearches: next });
  recentListeners.forEach((listener) => listener());
}
function rememberSearch(text: string) {
  const words = text.replace(/\s+/g, " ").trim();
  if (words.length < 2) return;
  const key = words.toLowerCase();
  setRecent([words, ...recent.filter((entry) => entry.toLowerCase() !== key)].slice(0, MAX_RECENT_SEARCHES));
}
export const clearRecentSearches = () => setRecent([]);
export function useRecentSearches(): string[] {
  return useSyncExternalStore(
    (listener) => {
      recentListeners.add(listener);
      return () => {
        recentListeners.delete(listener);
      };
    },
    () => recent,
  );
}

const SUGGEST_DELAY_MS = 120;

/**
 * Suggestions for what is being typed (products and brands), or with nothing typed, trending searches
 * and the biggest brands. The last answer stays while the next one comes, so the list doesn't flash.
 */
export function useSuggestions(text: string, city: string, enabled: boolean): SearchSuggestions | null {
  const [typed, setTyped] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setTyped(text), text.trim() === "" ? 0 : SUGGEST_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const words = typed.trim();
  const path: `/api/${string}` | null = enabled
    ? `/api/marketplace/search/suggest?${new URLSearchParams({ ...(words && { q: words }), city }).toString()}`
    : null;
  const { state: current } = useCatalog<SearchSuggestions>(path);
  const blank = words === "";
  const [last, setLast] = useState<{ blank: boolean; data: SearchSuggestions } | null>(null);
  if (current.status === "ready" && current.data !== last?.data) setLast({ blank, data: current.data });
  // The popular brands of an empty field are no match for the first letters typed, and the reverse.
  const asked = text.trim() === "";
  if (asked !== blank) return last?.blank === asked ? last.data : null;
  return current.status === "ready" ? current.data : last?.blank === blank ? last.data : null;
}
