"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { NeemMark, Wordmark } from "@/components/brand";
import { BoxIcon, ChevronDownIcon, GlobeIcon, MapPinIcon, DealFlame } from "@/components/icons";
import { LANGUAGE_NAMES, LOCALES, localeHref, stripLocale } from "@/lib/i18n";

import { CategoriesMenu } from "./categories-menu";
import { useMarket } from "./context";
import { MiniCart } from "./mini-cart";
import { PAGE } from "./parts";
import { Scroller } from "./scroller";
import { SearchBox } from "./search-box";
import { hasTabs, TabBar } from "./tab-bar";

const ITEM = "flex h-11 items-center gap-2 rounded-full px-2.5 text-[14px] font-medium text-heading hover:bg-surface-muted";

/**
 * The marketplace's header. On a computer one bar that stays: home, the categories, search, the
 * city, orders and the cart; the categories' row under it scrolls away. On a phone the name and the
 * city scroll away, and search with the cart stays.
 */
export function MarketHeader() {
  const { t, web, href, cityName, chooseCity } = useMarket();
  const pathname = stripLocale(usePathname());
  // Paying is one straight line: nothing to wander into, only the way back to the cart.
  const focused = pathname.startsWith("/checkout");
  const city = (
    <button type="button" onClick={chooseCity} aria-label={t("home.deliverTo", { city: cityName })} className={`${ITEM} min-w-0`}>
      <MapPinIcon size={18} className="shrink-0 text-mark" />
      <span className="max-w-[130px] truncate">{cityName}</span>
    </button>
  );
  return (
    <>
      <header className={`sticky z-40 border-b border-line bg-canvas md:top-0 ${focused ? "top-0" : "-top-14"}`}>
        <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-2 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2">
          {web("skip")}
        </a>
        <div className={`${PAGE} flex flex-wrap items-center gap-x-1 md:h-[67px] md:flex-nowrap lg:gap-x-2`}>
          <div className={`flex items-center ${focused ? "" : "w-full md:w-auto"}`}>
          <Link href={href("/market")} aria-label={`Neem, ${web("home")}`} dir="ltr" className="flex h-14 shrink-0 items-center gap-2 md:me-2">
            <NeemMark size={36} />
            <Wordmark className="text-[22px]" />
          </Link>
          {!focused && (
            <div className="ms-auto flex min-w-0 items-center md:hidden">
              {city}
              <Suspense>
                <LanguageMenu />
              </Suspense>
            </div>
          )}
          </div>
          {focused ? (
            <div className="ms-auto flex items-center">
              {city}
              <MiniCart />
            </div>
          ) : (
            <>
              <Suspense>
                <CategoriesMenu />
              </Suspense>
              <div className="flex w-full items-center gap-1 pb-2.5 md:w-auto md:flex-1 md:pb-0">
                <div className="min-w-0 flex-1">
                  <Suspense fallback={<div className="h-12 rounded-full border border-line bg-surface" />}>
                    <SearchBox />
                  </Suspense>
                </div>
                <div className="hidden items-center md:flex">
                  {city}
                  <Link href={href("/orders")} aria-label={web("orders")} className={ITEM}>
                    <BoxIcon size={20} />
                    <span className="hidden xl:inline">{web("orders")}</span>
                  </Link>
                </div>
                <MiniCart />
                <div className="hidden md:block">
                  <Suspense>
                    <LanguageMenu />
                  </Suspense>
                </div>
              </div>
            </>
          )}
        </div>
      </header>
      {/* Home shows the categories themselves. */}
      {!focused && pathname !== "/market" && (
        <Suspense fallback={<div className="hidden h-[45px] border-b border-line md:block" />}>
          <CategoryNav />
        </Suspense>
      )}
    </>
  );
}

/** The page's frame: it knows whether the phone's tab bar is there, so what sticks to the bottom sits above it. */
export function Frame({ children }: { children: React.ReactNode }) {
  const tabs = hasTabs(stripLocale(usePathname()));
  return (
    <div data-tabs={tabs || undefined} className="market flex min-h-dvh flex-col bg-canvas pb-[var(--tabs)] text-foreground">
      {children}
      <TabBar />
      <BackToTop />
    </div>
  );
}

/** After a long scroll on a computer, the way up. A phone's status bar does it already. */
function BackToTop() {
  const { web } = useMarket();
  const [far, setFar] = useState(false);
  useEffect(() => {
    const look = () => setFar(window.scrollY > 1400);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  if (!far) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0 })}
      className="fixed end-6 bottom-6 z-30 hidden h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[14px] font-semibold text-heading shadow-[0_8px_24px_rgb(0_0_0/0.14)] hover:border-mark/50 lg:flex">
      <ChevronDownIcon size={16} className="rotate-180" />
      {web("backToTop")}
    </button>
  );
}

/** The same page in another language (its search and filters kept). */
function LanguageMenu() {
  const { locale, web } = useMarket();
  const pathname = stripLocale(usePathname());
  const query = useSearchParams().toString();
  return (
    <label className="relative block rounded-full outline-mark has-focus-visible:outline-2">
      <span className={`${ITEM} pointer-events-none`}>
        <GlobeIcon size={18} />
        {locale.toUpperCase()}
        <ChevronDownIcon size={14} />
      </span>
      <select
        aria-label={web("language")}
        value={locale}
        // Another language is another document (its direction and fonts): a full load, not a client one.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        onChange={(event) => window.location.assign(`${localeHref(event.target.value as typeof locale, pathname)}${query ? `?${query}` : ""}`)}
        className="absolute inset-0 cursor-pointer opacity-0">
        {LOCALES.map((code) => (
          <option key={code} value={code} lang={code}>
            {LANGUAGE_NAMES[code]}
          </option>
        ))}
      </select>
    </label>
  );
}

function CategoryNav() {
  const { t, web, href, categories } = useMarket();
  const pathname = stripLocale(usePathname());
  const params = useSearchParams();
  const exploring = pathname === "/explore";
  const chosen = exploring ? params.get("category") : null;
  const link = "flex h-11 shrink-0 items-center border-b-2 px-2.5 text-[14px] whitespace-nowrap";
  const state = (on: boolean) => (on ? "border-mark font-semibold text-heading" : "border-transparent font-medium text-foreground-muted hover:text-heading");
  return (
    <nav aria-label={web("categories")} className="hidden border-b border-line md:block">
      <div className={PAGE}>
        <Scroller arrows="sm" outer="-mx-2.5">
      <Link href={href("/market")} aria-current={pathname === "/market" ? "page" : undefined} className={`${link} ${state(pathname === "/market")}`}>
        {web("home")}
      </Link>
      <Link href={`${href("/explore")}?deal=1`} className={`${link} gap-1.5 ${state(exploring && params.get("deal") === "1" && !chosen)}`}>
        <DealFlame />
        {t("home.tabDeals")}
      </Link>
      {categories
        .filter((category) => category.parentId === null)
        .map((category) => (
          <Link key={category.id} href={`${href("/explore")}?category=${category.id}`} aria-current={chosen === category.id ? "page" : undefined} className={`${link} ${state(chosen === category.id)}`}>
            {category.name}
          </Link>
        ))}
        </Scroller>
      </div>
    </nav>
  );
}

/** Every language as links, above the footer: the header hides them on small phones. */
export function LanguageLinks() {
  return (
    <Suspense>
      <Links />
    </Suspense>
  );
}
function Links() {
  const { locale } = useMarket();
  const pathname = stripLocale(usePathname());
  const query = useSearchParams().toString();
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {LOCALES.map((code) => (
        <li key={code}>
          <a
            href={`${localeHref(code, pathname)}${query ? `?${query}` : ""}`}
            hrefLang={code}
            lang={code}
            aria-current={code === locale ? "true" : undefined}
            className={`flex h-11 items-center px-3 text-[14px] ${code === locale ? "font-semibold text-heading" : "text-foreground-muted hover:text-heading"}`}>
            {LANGUAGE_NAMES[code]}
          </a>
        </li>
      ))}
    </ul>
  );
}
