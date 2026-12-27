"use client";

import { formatMad, type ListingState, unfoundListing } from "@neem/marketplace";
import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import type { SearchResult } from "@neem/lib/server/marketplace/search-read";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";

import { ChevronDownIcon, CloseIcon, DealFlame, FilterIcon, SparklesIcon } from "@/components/icons";
import type { WebSearch } from "@/lib/data/marketplace";
import { asGuest, marketFetch } from "@/lib/market/api";
import { listKeys } from "@/lib/market/list-keys";
import { useResource } from "@/lib/market/resource";
import { cleared, filterCount, toggled, withParam } from "@/lib/market/filters";

import { useMarket } from "./context";
import { Dialog } from "./dialog";
import { ExploreFilters } from "./explore-filters";
import { ExploreTabs } from "./explore-tabs";
import { barHeight, once } from "./home-feed";
import { useChanged } from "./live";
import { LoadMore } from "./load-more";
import { GRID, GRID_BESIDE, Message, PRIMARY, SECONDARY, TEXT_LINK } from "./parts";
import { ProductCard } from "./product-card";
import { Scroller } from "./scroller";
import { useFollowScroll } from "./follow-scroll";

const SORTS = ["relevance", "nearby", "price_asc", "price_desc", "newest"] as const;

type MyListing = { name: string; brand: string; state: ListingState };

/** Up to this many, the cards are large, with the photo beside the words. */
const LARGE = 2;

/**
 * Explore: the results, with the filters beside them on a computer and in a sheet on a phone. Every choice shows at once and the results follow from the server (the
 * address holds the search).
 */
export function ExploreView({ query, result, others }: { query: string; result: WebSearch; others: ListingCard[] }) {
  const { t, web, locale, href, city, cityName, cities, chooseCity, categories, concern, notify } = useMarket();
  const deliversTo = (ids: string[]) => {
    const first = cities.find((entry) => entry.id === ids[0])?.name ?? "";
    return ids.length > 1 ? t("explore.deliversToMore", { cities: first, count: ids.length - 1 }) : t("explore.deliversToCities", { cities: first });
  };
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shownQuery, setShownQuery] = useOptimistic(query);
  const [filtering, setFiltering] = useState(false);
  const params = useMemo(() => new URLSearchParams(shownQuery), [shownQuery]);
  const top = useRef<HTMLDivElement>(null);
  const side = useFollowScroll();
  const go = (next: URLSearchParams) => {
    // Far down the list: the new results start at the top, under the header.
    const above = top.current?.getBoundingClientRect().top ?? 0;
    if (above < 0) window.scrollBy({ top: above - barHeight(document.documentElement), behavior: "instant" });
    startTransition(() => {
      const text = next.toString();
      setShownQuery(text);
      router.push(`${href("/explore")}${text ? `?${text}` : ""}`, { scroll: false });
    });
  };

  // Every city: the API is asked for none.
  const place = new URLSearchParams(query).get("all") === "1" ? "" : `&city=${city}`;
  // A sentence nobody searched before: the API reads it once for everyone, then the page has it.
  useEffect(() => {
    if (!result.unread) return;
    let stopped = false;
    marketFetch<SearchResult>(`marketplace/search?${query}${place}`, asGuest)
      .then((read) => {
        if (!stopped && read.understood) startTransition(() => router.refresh());
      })
      // The words alone already gave results.
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [result.unread, query, place, router]);

  const q = params.get("q")?.trim() ?? "";
  const category = categories.find((entry) => entry.id === params.get("category"));
  // The category row shows its own choice; the button counts the rest.
  const count = filterCount(params) - (category && !q ? 1 : 0) - (params.has("sort") ? 1 : 0) - (params.has("all") ? 1 : 0);
  const { understood, total, cards } = result;
  const names = (list: { slug: string; name: string }[], slug: string) => list.find((entry) => entry.slug === slug)?.name ?? slug;
  const min = Number(params.get("min")) || null;
  const max = Number(params.get("max")) || null;
  const price = (from: number | null, to: number | null) =>
    from && to
      ? t("explore.priceBetween", { min: formatMad(from, locale), max: formatMad(to, locale) })
      : from
        ? t("explore.from", { price: formatMad(from, locale) })
        : t("explore.under", { price: formatMad(to ?? 0, locale) });

  // What is on, each with the way to take it off.
  const chips: { key: string; label: string; next: URLSearchParams }[] = [
    ...(category && q ? [{ key: "category", label: category.name, next: withParam(params, { category: null }) }] : []),
    ...params.getAll("brand").map((slug) => ({ key: `b${slug}`, label: names(result.facets.brands, slug), next: toggled(params, "brand", slug) })),
    ...params.getAll("shop").map((slug) => ({ key: `s${slug}`, label: names(result.facets.shops, slug), next: toggled(params, "shop", slug) })),
    ...params.getAll("concern").map((id) => ({ key: `c${id}`, label: concern(id), next: toggled(params, "concern", id) })),
    ...params.getAll("ingredient").map((name) => ({ key: `i${name}`, label: name, next: toggled(params, "ingredient", name) })),
    ...(min || max ? [{ key: "price", label: price(min, max), next: withParam(params, { min: null, max: null }) }] : []),
    ...(params.get("deal") === "1" ? [{ key: "deal", label: t("explore.deals"), next: withParam(params, { deal: null }) }] : []),
    ...(params.get("sim") === "1" ? [{ key: "sim", label: t("explore.canSimulate"), next: withParam(params, { sim: null }) }] : []),
  ];
  const chipItem = (chip: (typeof chips)[number]) => (
    <li key={chip.key}>
      <button type="button" onClick={() => go(chip.next)} aria-label={t("explore.remove", { label: chip.label })} className="flex h-9 items-center gap-1.5 rounded-full border border-transparent bg-highlight ps-3.5 pe-2.5 text-[13.5px] font-medium text-heading hover:border-mark">
        {chip.key === "deal" && <DealFlame size={15} />}
        <bdi>{chip.label}</bdi>
        <CloseIcon size={13} />
      </button>
    </li>
  );
  // The category stays: it is the page, not a filter on it.
  const clear = () => go(withParam(cleared(params), { category: q ? null : params.get("category"), sort: params.get("sort"), all: params.get("all") }));
  const read = understood && [
    understood.category && categories.find((entry) => entry.id === understood.category)?.name,
    ...understood.concerns.map(concern),
    ...understood.ingredients,
    understood.brand?.name,
    (understood.minPrice || understood.maxPrice) && price(understood.minPrice, understood.maxPrice),
    understood.keywords,
  ].filter(Boolean);

  // "Load more": the runs after the page's own, dropped when the search changes (`key` below).
  const listKey = `${query}|${city}`;
  const [more, setMore] = useState<{ key: string; cards: ListingCard[]; pages: number }>({ key: listKey, cards: [], pages: 1 });
  const extra = more.key === listKey ? more : { key: listKey, cards: [], pages: 1 };
  const [loadingMore, setLoadingMore] = useState(false);
  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = await marketFetch<SearchResult>(`marketplace/search?${query}${place}&page=${extra.pages}`, asGuest);
      const had = new Set([...cards, ...extra.cards].map((card) => card.slug));
      setMore({ key: listKey, cards: [...extra.cards, ...next.cards.filter((card) => !had.has(card.slug))], pages: extra.pages + 1 });
    } catch {
      notify({ id: "explore", tone: "bad", title: t("home.loadFailed"), body: web("offline") });
    }
    setLoadingMore(false);
  };

  useChanged(listKeys(extra.cards), () => {
    if (extra.pages < 2) return;
    Promise.all(Array.from({ length: extra.pages - 1 }, (_, index) => marketFetch<SearchResult>(`marketplace/search?${query}${place}&page=${index + 1}`, asGuest)))
      .then((pages) => setMore({ key: listKey, cards: pages.flatMap((page) => page.cards), pages: extra.pages }))
      // What shows stays.
      .catch(() => {});
  });
  const elsewhere = result.elsewhere;

  // Nothing sold here at all: no filter could help, so the page keeps its whole width.
  const beside = result.facets.brands.length > 0 || count > 0;
  const cardGrid = beside ? GRID_BESIDE : GRID;
  const large = total <= LARGE;
  const grid = large ? "grid grid-cols-2 gap-2.5 sm:gap-4" : cardGrid;
  const everywhere = params.get("all") === "1";
  const placeStyle = (on: boolean) => `py-1 underline-offset-4 hover:underline ${on ? "font-semibold text-mark" : ""}`;
  const countLabel = t(total === 1 ? "explore.resultsOne" : "explore.resultsMany", { count: total });
  const summary = (className: string) => (
    <p aria-live="polite" className={`text-[14.5px] leading-snug text-foreground-muted ${className}`}>
      {countLabel}
      {" · "}
      <button type="button" onClick={everywhere ? () => go(withParam(params, { all: null })) : chooseCity} className={placeStyle(!everywhere)}>
        {t("explore.deliversTo", { city: cityName })}
      </button>
      {" · "}
      <button type="button" aria-pressed={everywhere} onClick={() => go(withParam(params, { all: everywhere ? null : "1" }))} className={placeStyle(everywhere)}>
        {t("explore.allCities")}
      </button>
    </p>
  );

  return (
    <div>
      <div className="min-w-0">
        <div className="mb-4 md:hidden">
          <CategoryChips params={params} go={go} />
        </div>
        {!q && <ExploreTabs params={params} show="products" />}
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.01em] text-heading sm:text-[34px] rtl:text-right rtl:tracking-normal" dir="auto">
          {q ? `“${q}”` : (category?.name ?? (params.get("deal") === "1" ? t("home.deals") : web("exploreTitle")))}
        </h1>
        {summary("mt-1 lg:hidden")}
      </div>

      <div ref={top} className={beside ? "lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8" : ""}>
        {beside && (
          <aside ref={side} aria-label={t("explore.filters")} className="sticky top-[calc(var(--bar)+16px)] mt-4 mb-4 hidden h-fit rounded-xl border border-line bg-surface p-4 lg:block">
            <div className="mb-1 flex h-9 items-center justify-between">
              <h2 className="text-[17px] font-semibold text-heading">{t("explore.filters")}</h2>
              {count > 0 && (
                <button type="button" onClick={clear} className="h-9 text-[14px] font-semibold text-mark underline-offset-4 hover:underline">
                  {t("explore.clearAll")}
                </button>
              )}
            </div>
            <ExploreFilters facets={result.facets} params={params} go={go} />
          </aside>
        )}
        <div className="min-w-0">
          {/* Stays under the header; the title above it scrolls away. */}
          <div className="sticky top-[var(--bar)] z-20 -mx-4 mt-1 flex items-start gap-2 bg-canvas px-4 py-2.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-0 lg:justify-between lg:gap-4 lg:px-0 lg:py-4">
            <div className="hidden min-h-10 min-w-0 flex-wrap items-center gap-x-4 gap-y-2 lg:flex">
              {summary("")}
              {chips.length > 0 && <ul className="flex flex-wrap gap-2">{chips.map(chipItem)}</ul>}
            </div>
            <button type="button" onClick={() => setFiltering(true)} className={`${SECONDARY} flex-1 px-4 sm:flex-none lg:hidden`}>
              <FilterIcon size={17} />
              {t("explore.filters")}
              {count > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-brand text-[11.5px] text-on-brand">{count}</span>}
            </button>
            <label className="relative flex-1 sm:flex-none lg:shrink-0">
              <span className="sr-only">{t("explore.sortTitle")}</span>
              <select
                value={params.get("sort") ?? "relevance"}
                onChange={(event) => go(withParam(params, { sort: event.target.value === "relevance" ? null : event.target.value }))}
                className={`${SECONDARY} w-full cursor-pointer appearance-none truncate ps-4 pe-9 text-start lg:h-10 lg:min-h-10`}>
                {SORTS.map((sort) => (
                  <option key={sort} value={sort}>
                    {t(`explore.sort.${sort}`)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon size={15} className="pointer-events-none absolute inset-y-0 end-3.5 my-auto text-heading" />
            </label>
          </div>

          {read && read.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-highlight lg:mb-4 px-4 py-3 text-[14px] text-heading">
              <SparklesIcon size={17} className="text-mark" />
              <span className="font-semibold">{t("explore.understood")}</span>
              <span>{read.join(" · ")}</span>
              <button type="button" onClick={() => go(withParam(params, { ai: "0" }))} className="ms-auto font-semibold text-mark underline-offset-2 hover:underline">
                {t("explore.exactWords")}
              </button>
            </div>
          )}

          {chips.length > 0 && (
            <ul className="mt-3 flex flex-wrap items-center gap-2 lg:hidden">
              {chips.map(chipItem)}
              <li>
                <button type="button" onClick={clear} className={`h-9 px-2 text-[13.5px] ${TEXT_LINK}`}>
                  {t("explore.clearAll")}
                </button>
              </li>
            </ul>
          )}

          {q && <OwnProduct words={q} />}
          <div className={`mt-3 transition-opacity lg:mt-0 ${pending ? "opacity-55" : ""}`} aria-busy={pending}>
            {cards.length > 0 ? (
              <>
                <div className={grid}>
                  {once([...cards, ...extra.cards]).map((product, index) => (
                    <ProductCard key={product.slug} product={product} preload={index < 6} wide={large} />
                  ))}
                </div>
                <LoadMore shown={cards.length + extra.cards.length} total={total} loading={loadingMore} grid={cardGrid} onMore={() => void loadMore()} />
              </>
            ) : elsewhere.length > 0 ? null : (
              <Message
                title={category && count === 0 && !q ? t("explore.emptyCategory") : t("explore.noResultsTitle")}
                body={category && count === 0 && !q ? t("explore.emptyCategoryBody", { city: cityName }) : t("explore.noResultsBody")}>
                {count > 0 ? (
                  <button type="button" onClick={clear} className={SECONDARY}>
                    {t("explore.clearAll")}
                  </button>
                ) : (
                  <Link href={href("/explore")} className={SECONDARY}>
                    {t("explore.allProducts")}
                  </Link>
                )}
              </Message>
            )}
          </div>
          {elsewhere.length > 0 && (
            <section className={cards.length > 0 ? "mt-12" : "mt-3 lg:mt-0"}>
              <h2 className="text-[20px] font-semibold text-heading sm:text-[22px]">{t("explore.elsewhereTitle", { city: cityName })}</h2>
              <p className="mt-1 mb-4 text-[14.5px] text-foreground-muted">
                {t("explore.elsewhereBody")}{" "}
                <button type="button" onClick={chooseCity} className={`py-1 text-[14.5px] ${TEXT_LINK}`}>
                  {t("shopPage.changeCity")}
                </button>
              </p>
              <div className={cardGrid}>
                {elsewhere.map((product) => (
                  <ProductCard key={product.slug} product={product} deliversTo={deliversTo(product.cities)} />
                ))}
              </div>
            </section>
          )}
          {others.length > 0 && (
            <section className="mt-12">
              <h2 className="mb-3.5 text-[20px] font-semibold text-heading sm:text-[22px]">{web("moreToExplore")}</h2>
              <div className={cardGrid}>
                {others.map((product) => (
                  <ProductCard key={product.slug} product={product} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <Dialog
        open={filtering}
        onClose={() => setFiltering(false)}
        title={t("explore.filters")}
        footer={
          <div className="flex gap-3">
            <button type="button" onClick={clear} className={SECONDARY}>
              {t("explore.reset")}
            </button>
            <button type="button" onClick={() => setFiltering(false)} className={`${PRIMARY} flex-1`}>
              {total === 0 ? t("explore.showNone") : t(total === 1 ? "explore.showOne" : "explore.showMany", { count: total })}
            </button>
          </div>
        }>
        <ExploreFilters facets={result.facets} params={params} go={go} />
      </Dialog>
    </div>
  );
}

/** The seller searches for their own product, and buyers can't find it yet: why, and where to look. */
function OwnProduct({ words }: { words: string }) {
  const { t, href } = useMarket();
  const hasShop = !!useResource<{ shop: object | null }>("my-shop").data?.shop;
  const listings = useResource<{ listings: MyListing[] }>(hasShop ? "my-shop/products" : null).data?.listings;
  const own = listings && unfoundListing(listings, words);
  if (!own || own.state === "live") return null;
  return (
    <div className="mt-3 mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-[14.5px] lg:mt-0">
      <p className="font-semibold text-heading">{t("explore.own.title", { name: own.name })}</p>
      <p className="mt-0.5 text-foreground">{t(`explore.own.${own.state}`)}</p>
      <Link href={href("/seller/products")} className={`mt-1 inline-block py-1 ${TEXT_LINK}`}>
        {t("explore.own.open")}
      </Link>
    </div>
  );
}

/** The categories across the top on a phone, where the header has no room for them. */
export function CategoryChips({ params, go }: { params: URLSearchParams; go: (next: URLSearchParams) => void }) {
  const { t, web, categories } = useMarket();
  const chosen = params.get("category");
  const chip = (id: string | null, name: string) => (
    <button
      key={id ?? "all"}
      type="button"
      aria-pressed={chosen === id}
      onClick={() => go(withParam(params, { category: id }))}
      className={`h-10 shrink-0 rounded-full border px-4 text-[14px] font-medium whitespace-nowrap ${chosen === id ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-heading hover:border-mark hover:bg-highlight"}`}>
      {name}
    </button>
  );
  return (
    <nav aria-label={web("categories")}>
      <Scroller arrows="sm" outer="-mx-4 sm:-mx-6" className="gap-2 px-4 sm:px-6">
        {chip(null, t("shopPage.all"))}
        {categories.filter((entry) => entry.parentId === null).map((entry) => chip(entry.id, entry.name))}
      </Scroller>
    </nav>
  );
}
