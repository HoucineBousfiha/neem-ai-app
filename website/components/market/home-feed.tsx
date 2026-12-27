"use client";

import { DealFlame } from "@/components/icons";
import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import type { SearchResult } from "@neem/lib/server/marketplace/search-read";
import { useRef, useState } from "react";

import type { Category } from "@/lib/data/marketplace";
import { asGuest, marketFetch } from "@/lib/market/api";

import { listKeys } from "@/lib/market/list-keys";

import { useMarket } from "./context";
import { CardSkeletons, GRID } from "./parts";
import { ProductCard } from "./product-card";
import { useChanged } from "./live";
import { LoadMore } from "./load-more";
import { Scroller } from "./scroller";

type Shown = { cards: ListingCard[]; total: number; pages: number };

/** Every product on Home, switched in place by tabs that stay under the header. */
export function HomeFeed({ first, categories }: { first: { cards: ListingCard[]; total: number }; categories: Category[] }) {
  const { t, web, shown: cities, notify } = useMarket();
  const [tab, setTab] = useState("");
  const [read, setRead] = useState<Record<string, Shown>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const tabs = [
    { query: "", label: t("home.tabAll") },
    { query: "deal=1", label: t("home.tabDeals") },
    { query: "sort=newest", label: t("home.tabNew") },
    ...categories.map((category) => ({ query: `category=${category.id}`, label: category.name })),
  ];
  // The chosen cities' own products: another choice starts again (the page brings its first ones).
  const key = (query: string) => `${cities}|${query}`;
  const shown: Shown | undefined = read[key(tab)] ?? (tab === "" ? { ...first, pages: 1 } : undefined);

  const feedPath = (query: string, page: number) => `marketplace/search?ai=0&city=${cities}&page=${page}${query && `&${query}`}`;
  const load = async (query: string, before?: Shown) => {
    const at = key(query);
    setLoading(at);
    setFailed(null);
    try {
      const page = before?.pages ?? 0;
      const result = await marketFetch<SearchResult>(feedPath(query, page), asGuest);
      const had = new Set(before?.cards.map((card) => card.slug));
      setRead((all) => ({
        ...all,
        [at]: { cards: [...(before?.cards ?? []), ...result.cards.filter((card) => !had.has(card.slug))], total: before?.total ?? result.total, pages: page + 1 },
      }));
    } catch {
      setFailed(at);
      if (before) notify({ id: "feed", tone: "bad", title: t("home.loadFailed"), body: web("offline") });
    }
    setLoading((now) => (now === at ? null : now));
  };
  // A product came or left, a price changed: the tabs read here are read again, the open one at once.
  useChanged(listKeys(shown?.cards ?? []), () => {
    const at = key(tab);
    const open = read[at];
    setRead(open ? { [at]: open } : {});
    if (!open) return;
    Promise.all(Array.from({ length: open.pages }, (_, page) => marketFetch<SearchResult>(feedPath(tab, page), asGuest)))
      .then((pages) => setRead((all) => ({ ...all, [at]: { cards: once(pages.flatMap((page) => page.cards)), total: pages[0]!.total, pages: pages.length } })))
      // What shows stays.
      .catch(() => {});
  });
  const pick = (query: string) => {
    setTab(query);
    if (query !== "" && !read[key(query)]) void load(query);
    // Down the list: the new tab starts at its first product, at once.
    const from = top.current!.getBoundingClientRect().top + window.scrollY - barHeight(top.current!);
    if (window.scrollY > from) window.scrollTo({ top: from, behavior: "instant" });
  };

  return (
    <section aria-label={t("home.gridTitle")}>
      <div ref={top} />
      <div className="sticky top-[var(--bar)] z-20 -mx-4 mb-4 border-b border-line bg-canvas px-4 sm:-mx-6 sm:px-6">
        <Scroller arrows="sm" className="gap-1">
          {tabs.map(({ query, label }) => (
            <button
              key={query}
              type="button"
              aria-pressed={tab === query}
              onClick={() => pick(query)}
              className={`flex h-12 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] whitespace-nowrap first:ps-0 ${tab === query ? "border-mark font-semibold text-heading" : "border-transparent font-medium text-foreground-muted hover:text-heading"}`}>
              {query === "deal=1" && <DealFlame />}
              {label}
            </button>
          ))}
        </Scroller>
      </div>
      {/* Tall enough that a short tab doesn't pull the page up. */}
      <div className="min-h-[60vh]">
        {shown ? (
          shown.cards.length === 0 ? (
            <p className="py-10 text-center text-[15px] text-foreground-muted">{t("home.gridEmpty")}</p>
          ) : (
            <>
              <div className={GRID}>
                {shown.cards.map((product) => (
                  <ProductCard key={product.slug} product={product} />
                ))}
              </div>
              <LoadMore shown={shown.cards.length} total={shown.total} loading={loading === key(tab)} onMore={() => void load(tab, shown)} />
            </>
          )
        ) : failed === key(tab) ? (
          <div className="py-10 text-center">
            <p className="text-[15px] text-foreground-muted">{t("home.loadFailed")}</p>
            <button type="button" onClick={() => void load(tab)} className="mt-2 h-11 px-3 text-[14.5px] font-semibold text-mark underline-offset-4 hover:underline">
              {web("retry")}
            </button>
          </div>
        ) : (
          <CardSkeletons count={10} />
        )}
      </div>
    </section>
  );
}

/** Each product once: one that moved between two reads could come in both. */
export const once = (cards: ListingCard[]) => [...new Map(cards.map((card) => [card.slug, card])).values()];

/** The header's height as it sticks (globals.css `--bar`). */
export const barHeight = (element: Element) => parseFloat(getComputedStyle(element).getPropertyValue("--bar")) || 0;
