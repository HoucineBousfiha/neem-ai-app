"use client";

import { createContext, useContext } from "react";

import { getDict, localeHref, type Locale } from "@/lib/i18n";

const LocaleContext = createContext<Locale>("en");

/** The page's language, for client components (set once by each root layout). */
export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** The page's language, its text and its links. */
export function useLocale() {
  const locale = useContext(LocaleContext);
  return { locale, t: getDict(locale), href: (path: string) => localeHref(locale, path) };
}
