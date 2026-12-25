"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ChevronDownIcon, GlobeIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { THEME_OPTIONS, useTheme } from "@/components/theme";
import { LANGUAGE_NAMES, LOCALES, localeHref, stripLocale, type Locale } from "@/lib/i18n";

import { useMarket } from "./context";
import { PAGE } from "./parts";

/**
 * The thin green bar above the header: why to buy here, the language and the appearance. It scrolls
 * away with the page; only the header stays. The one place for both settings (not in the footer).
 */
export function TopBar() {
  const { web } = useMarket();
  return <SiteBar short={web("topShort")} long={web("topLong")} skip={web("skip")} language={web("language")} />;
}

/** The bar itself, for any part of the site (the seller area says its own line, over its `full` width). */
export function SiteBar({ short, long, skip, language, full = false }: { short: string; long: string; skip: string; language: string; full?: boolean }) {
  return (
    <div className="relative bg-brand-deep text-on-brand">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-2 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:text-heading">
        {skip}
      </a>
      <div className={`${full ? "px-4 sm:px-6" : PAGE} flex h-10 items-center justify-between gap-3`}>
        <p className="min-w-0 truncate text-[13px] font-medium">
          <span className="lg:hidden">{short}</span>
          <span className="hidden lg:inline">{long}</span>
        </p>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Suspense>
            <Languages label={language} />
          </Suspense>
          <span aria-hidden="true" className="h-4 w-px bg-on-brand/25 max-[359px]:hidden" />
          <Appearance />
        </div>
      </div>
    </div>
  );
}

const QUIET = "text-on-brand/75 hover:bg-white/10 hover:text-on-brand";
const ON = "bg-white/15 font-semibold text-on-brand";
const ITEM = "flex h-8 items-center rounded-full text-[13px] focus-visible:outline-offset-0 focus-visible:outline-on-brand";

/** The same page in another language, its search and filters kept: links on a computer, the phone's own list on a phone. */
function Languages({ label }: { label: string }) {
  const { locale } = useLocale();
  const pathname = stripLocale(usePathname());
  const query = useSearchParams().toString();
  const to = (code: Locale) => `${localeHref(code, pathname)}${query ? `?${query}` : ""}`;
  return (
    <>
      <ul aria-label={label} className="hidden items-center gap-1 md:flex">
        {LOCALES.map((code) => (
          <li key={code}>
            <a href={to(code)} hrefLang={code} lang={code} aria-current={code === locale ? "true" : undefined} className={`${ITEM} px-3 ${code === locale ? ON : QUIET}`}>
              {LANGUAGE_NAMES[code]}
            </a>
          </li>
        ))}
      </ul>
      <label className="relative block rounded-full outline-on-brand has-focus-visible:outline-2 md:hidden">
        <span className={`${ITEM} pointer-events-none gap-1.5 px-2 font-medium`}>
          <GlobeIcon size={16} className="max-[359px]:hidden" />
          {locale.toUpperCase()}
          <ChevronDownIcon size={12} />
        </span>
        <select
          aria-label={label}
          value={locale}
          // Another language is another document (its direction and fonts): a full load, not a client one.
          onChange={(event) => window.location.assign(to(event.target.value as Locale))}
          className="absolute inset-0 cursor-pointer opacity-0">
          {LOCALES.map((code) => (
            <option key={code} value={code} lang={code}>
              {LANGUAGE_NAMES[code]}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** System, Light or Dark: with their names where there is room. */
function Appearance() {
  const { t } = useLocale();
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label={t.theme.appearance} className="flex items-center gap-0.5">
      {THEME_OPTIONS.map(({ value, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={value === theme}
          aria-label={t.theme[value]}
          title={t.theme[value]}
          onClick={() => setTheme(value)}
          className={`${ITEM} gap-1.5 px-2 lg:px-2.5 ${value === theme ? ON : QUIET}`}>
          <Icon size={15} />
          <span className="hidden lg:inline">{t.theme[value]}</span>
        </button>
      ))}
    </div>
  );
}
