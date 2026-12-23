import { router } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";

import type { SearchFacets, SearchSort, Understood } from "@/lib/server/marketplace/search";
import type { MarketplaceSearchResponse } from "@/lib/server/routes/marketplace/search";

import { type CatalogState, useCatalog } from "./catalog";

export type { SearchFacets, SearchSort, Understood };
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
  maxPrice: number | null;
};

export type ExploreState = {
  text: string;
  /** The buyer pressed Search: the AI may read the words (not while they type). */
  submitted: boolean;
  /** "Search the exact words": no AI reading. */
  exact: boolean;
  filters: ExploreFilters;
  sort: SearchSort;
  /** Every city's shops, not only those delivering to the buyer's. */
  allCities: boolean;
  /** Bumped to put the cursor in the search field (Home's search). */
  focus: number;
};

export const NO_FILTERS: ExploreFilters = { category: null, brands: [], shops: [], concerns: [], ingredients: [], maxPrice: null };
const INITIAL: ExploreState = { text: "", submitted: false, exact: false, filters: NO_FILTERS, sort: "relevance", allCities: false, focus: 0 };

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
export const submitSearch = () => set({ submitted: state.text.trim() !== "", exact: false });
export const searchExactWords = () => set({ exact: true });
export const setSort = (sort: SearchSort) => set({ sort });
export const setAllCities = (allCities: boolean) => set({ allCities });
export const setFilters = (patch: Partial<ExploreFilters>) => set({ filters: { ...state.filters, ...patch } });
export const clearFilters = () => set({ filters: NO_FILTERS, sort: "relevance", allCities: false });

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
  (explore.filters.maxPrice !== null ? 1 : 0) +
  (explore.sort !== "relevance" ? 1 : 0) +
  (explore.allCities ? 1 : 0);

/** Opens Explore from elsewhere (Home) with a fresh search: a category, a brand, a sort, or the cursor in the field. */
export function openExplore(start: { category?: string; brand?: string; sort?: SearchSort; focus?: boolean } = {}) {
  set({
    ...INITIAL,
    sort: start.sort ?? "relevance",
    filters: { ...NO_FILTERS, category: start.category ?? null, brands: start.brand ? [start.brand] : [] },
    focus: start.focus ? state.focus + 1 : state.focus,
  });
  router.navigate("/explore");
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
export function applyExploreLink(link: { q?: string; category?: string; brand?: string; concern?: string; sort?: string }) {
  const sort = (["relevance", "price_asc", "price_desc", "newest"] as const).find((value) => value === link.sort) ?? "relevance";
  const text = (link.q ?? "").slice(0, 120);
  set({
    ...INITIAL,
    text,
    submitted: text.trim() !== "",
    sort,
    filters: { ...NO_FILTERS, category: link.category ?? null, brands: link.brand ? [link.brand] : [], concerns: link.concern ? [link.concern] : [] },
    focus: state.focus,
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
  if (filters.maxPrice !== null) params.set("max", String(filters.maxPrice));
  if (explore.sort !== "relevance") params.set("sort", explore.sort);
  if (!explore.allCities) params.set("city", city);
  // The AI reads a search only once it's sent, and not when the buyer asked for the exact words.
  if (!explore.submitted || explore.exact) params.set("ai", "0");
  return `/api/marketplace/search?${params.toString()}`;
}

/**
 * The results for the current search, read again as it changes (the words once typing pauses).
 * While a new answer comes, the last one stays on screen (`stale`), so the grid doesn't flash.
 */
export function useSearchResults(explore: ExploreState, city: string): { state: CatalogState<SearchResults>; stale: boolean; refresh: () => Promise<void> } {
  // Typing waits for a pause; a sent search (or a cleared field) goes at once.
  const [paused, setPaused] = useState(explore.text);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(explore.text), TYPING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [explore.text]);
  const typed = explore.submitted || explore.text === "" ? explore.text : paused;

  const { state: current, refresh } = useCatalog<SearchResults>(searchPath(explore, typed, city));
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
