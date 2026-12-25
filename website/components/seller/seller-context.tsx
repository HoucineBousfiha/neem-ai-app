"use client";

import { createContext, useContext, useMemo } from "react";

import { type Locale, localeHref } from "@/lib/i18n";
import type { MyShopResponse } from "@/lib/seller/api";
import { type SellerStrings, translate } from "@/lib/seller/translate";

type Shop = NonNullable<MyShopResponse["shop"]>;
type Value = { locale: Locale; strings: SellerStrings; shop: Shop | null };

const SellerContext = createContext<Value | null>(null);

/** The page's language and its strings (picked on the server), and once known, the shop. */
export function SellerProvider({ locale, strings, shop = null, children }: { locale: Locale; strings: SellerStrings; shop?: Shop | null; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, strings, shop }), [locale, strings, shop]);
  return <SellerContext.Provider value={value}>{children}</SellerContext.Provider>;
}

/** `t` over the app's `market.*` strings and the website's `web.*`, the language, links in it, the shop. */
export function useSeller() {
  const value = useContext(SellerContext);
  if (!value) throw new Error("useSeller outside SellerProvider");
  const { locale, strings, shop } = value;
  return {
    locale,
    shop,
    w: strings.web,
    t: (path: string, values?: Record<string, string | number>) => translate(strings, path, values),
    href: (path: string) => localeHref(locale, path),
  };
}
