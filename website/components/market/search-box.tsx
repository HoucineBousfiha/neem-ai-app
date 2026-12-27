"use client";

import type { SearchSuggestions } from "@neem/lib/server/marketplace/search-read";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { CloseIcon, SearchIcon } from "@/components/icons";
import { stripLocale } from "@/lib/i18n";
import { asGuest, marketFetch } from "@/lib/market/api";

import { useMarket } from "./context";
import { FIELD, Thumb } from "./parts";

/**
 * The marketplace's search, in the header of every page. While typing it suggests products and
 * brands; Enter searches the words (a sentence too: "serum for dark spots under 200"). Without
 * JavaScript the form still searches.
 */
export function SearchBox() {
  const pathname = stripLocale(usePathname());
  const current = useSearchParams().get("q") ?? "";
  const words = pathname === "/explore" ? current : "";
  // A new search, or leaving the results, starts the box again with its words.
  return <Box key={words} initial={words} />;
}

function Box({ initial }: { initial: string }) {
  const { t, href, shown: cities } = useMarket();
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [open, setOpen] = useState(false);
  const [suggested, setSuggested] = useState<{ for: string; found: SearchSuggestions } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const query = text.trim();

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    const timer = setTimeout(
      () => {
        marketFetch<SearchSuggestions>(`marketplace/search/suggest?q=${encodeURIComponent(query)}&city=${cities}`, asGuest)
          .then((found) => !stopped && setSuggested({ for: query, found }))
          // Suggestions are a help: searching works without them.
          .catch(() => {});
      },
      query ? 180 : 0,
    );
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [open, query, cities]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!form.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  const search = (value: string) => {
    setOpen(false);
    input.current?.blur();
    router.push(value ? `${href("/explore")}?q=${encodeURIComponent(value)}` : href("/explore"));
  };
  const found = suggested?.found;
  const row = "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-start text-[14.5px] text-foreground hover:bg-surface-muted";
  const heading = "px-4 pt-3 pb-1 text-[12.5px] font-semibold text-foreground-muted";
  const shows = open && (query !== "" || (found && (found.brands.length > 0 || found.trending.length > 0)));

  return (
    <form
      ref={form}
      role="search"
      action={href("/explore")}
      onSubmit={(event) => {
        event.preventDefault();
        search(query);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
      className="relative w-full">
      <SearchIcon size={19} className="pointer-events-none absolute start-4 top-3.5 text-foreground-muted" />
      <input
        ref={input}
        type="text"
        enterKeyHint="search"
        name="q"
        maxLength={120}
        autoComplete="off"
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        placeholder={t("explore.searchPlaceholder")}
        aria-label={t("explore.openSearch")}
        // Empty, it follows the page (the hint starts beside the icon in Arabic); typed words follow their own language.
        dir={text ? "auto" : undefined}
        className={`${FIELD} rounded-full ps-11 ${text ? "pe-12" : "pe-3"} text-ellipsis placeholder:text-start`}
      />
      {text && (
        <button
          type="button"
          aria-label={t("explore.clearSearch")}
          onClick={() => {
            setText("");
            input.current?.focus();
          }}
          className="absolute end-1 top-1 flex size-10 items-center justify-center rounded-full text-foreground-muted hover:text-heading">
          <CloseIcon size={16} />
        </button>
      )}
      {shows && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 max-h-[min(70dvh,520px)] overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-[0_16px_40px_rgb(0_0_0/0.14)]">
          {query && (
            <button type="submit" className={`${row} font-semibold text-heading`}>
              <SearchIcon size={18} className="shrink-0 text-mark" />
              <span className="truncate">{t("explore.searchFor", { query })}</span>
            </button>
          )}
          {found && found.trending.length > 0 && !query && (
            <>
              <p className={heading}>{t("explore.trendingTitle")}</p>
              {found.trending.map((words) => (
                <button key={words} type="button" onClick={() => search(words)} className={row}>
                  <SearchIcon size={16} className="shrink-0 text-foreground-muted" />
                  <span dir="auto">{words}</span>
                </button>
              ))}
            </>
          )}
          {found?.products.map((product) => (
            <Link key={product.slug} href={href(`/products/${product.slug}`)} onClick={() => setOpen(false)} className={row}>
              <Thumb path={product.imagePath} icon={product.icon} size={40} />
              <span className="min-w-0">
                <span className="block truncate font-medium" dir="auto">
                  {product.name}
                </span>
                <span className="block truncate text-[12.5px] text-foreground-muted">{product.elsewhere ? `${product.brand} · ${t("explore.elsewhereHint")}` : product.brand}</span>
              </span>
            </Link>
          ))}
          {found && found.brands.length > 0 && (
            <>
              {!query && <p className={heading}>{t("explore.popularBrands")}</p>}
              {found.brands.map((brand) => (
                <Link key={brand.slug} href={`${href("/explore")}?brand=${brand.slug}`} onClick={() => setOpen(false)} className={`${row} justify-between`}>
                  <span className="font-medium">{brand.name}</span>
                  <span className="text-[12.5px] text-foreground-muted">{t(brand.count === 1 ? "explore.brandProductsOne" : "explore.brandProductsMany", { count: brand.count })}</span>
                </Link>
              ))}
            </>
          )}
        </div>
      )}
    </form>
  );
}
