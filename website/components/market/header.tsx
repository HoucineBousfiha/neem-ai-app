"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { NeemMark, Wordmark } from "@/components/brand";
import { ChevronDownIcon, DealFlame, MapPinIcon, SparklesIcon } from "@/components/icons";
import { stripLocale } from "@/lib/i18n";

import { AccountMenu, SignInPill } from "./account/account-menu";
import { CategoriesMenu } from "./categories-menu";
import { useMarket } from "./context";
import { MiniCart } from "./mini-cart";
import { PAGE } from "./parts";
import { Scroller } from "./scroller";
import { SearchBox } from "./search-box";
import { hasTabs, TabBar } from "./tab-bar";
import { TopBar } from "./top-bar";
import { YourCity } from "./your-city";

const ITEM = "flex h-11 items-center gap-2 rounded-full px-2.5 text-[14px] font-medium text-heading hover:bg-surface-muted";

/**
 * The marketplace's header. On a computer one bar that stays: home, the categories, search, the
 * city, simulations, the account and the cart; the categories' row under it scrolls away. On a phone the name and the
 * city scroll away, and search with the cart stays. The green bar above (`TopBar`) always scrolls away.
 */
export function MarketHeader() {
  const { t, web, locale, href, cityName, areaLabel, chooseCities, chooseDelivery } = useMarket();
  const pathname = stripLocale(usePathname());
  // Paying is one straight line: nothing to wander into, only the way back to the cart.
  const focused = pathname.startsWith("/checkout");
  // Which cities the products come from; while paying, only where the order goes.
  const city = (
    <button type="button" onClick={focused ? () => chooseDelivery() : chooseCities} aria-label={focused ? t("home.deliverTo", { city: cityName }) : `${t("city.title")}: ${areaLabel}. ${t("city.ordersGoTo", { city: cityName })}`} className={`${ITEM} min-w-0`}>
      <MapPinIcon size={18} className="shrink-0 text-mark" />
      <span className="max-w-[130px] truncate">{focused ? cityName : areaLabel}</span>
    </button>
  );
  return (
    <>
      <TopBar />
      <header className={`sticky z-40 border-b border-line bg-canvas md:top-0 ${focused ? "top-0" : "-top-14"}`}>
        <div className={`${PAGE} flex flex-wrap items-center gap-x-1 md:h-[67px] md:flex-nowrap lg:gap-x-2`}>
          <div className={`flex items-center ${focused ? "" : "w-full md:w-auto"}`}>
          <Link href={href("/market")} aria-label={`Neem, ${web("home")}`} dir="ltr" className="flex h-14 shrink-0 items-center gap-2 md:me-2">
            <NeemMark size={36} />
            {/* French words are long: on a narrow phone the mark alone leaves room for "Toutes les villes". */}
            <Wordmark className={`text-[22px] ${locale === "fr" && !focused ? "max-[429px]:hidden" : ""}`} />
          </Link>
          {!focused && (
            <div className="ms-auto flex min-w-0 items-center md:hidden">
              {city}
              <SignInPill />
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
                  <Link href={href("/simulate")} aria-label={t("simulate.title")} className={ITEM}>
                    <SparklesIcon size={20} />
                    <span className="hidden xl:inline">{t("simulate.title")}</span>
                  </Link>
                  <AccountMenu />
                </div>
                <MiniCart />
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
      {!focused && <YourCity />}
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
      className="fixed end-6 bottom-6 z-30 hidden h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-[14px] font-semibold text-heading shadow-[0_8px_24px_rgb(0_0_0/0.14)] hover:border-mark hover:bg-highlight lg:flex">
      <ChevronDownIcon size={16} className="rotate-180" />
      {web("backToTop")}
    </button>
  );
}

function CategoryNav() {
  const { t, web, href, categories } = useMarket();
  const pathname = stripLocale(usePathname());
  const params = useSearchParams();
  // These lead to products: none of them is on while Explore lists shops.
  const exploring = pathname === "/explore" && params.get("show") !== "shops";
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
