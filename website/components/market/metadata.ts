import type { Metadata } from "next";

import type { Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/i18n/metadata";
import { marketStrings } from "@/lib/market/strings";
import { translators } from "@/lib/market/t";

export async function marketMetadata(locale: Locale, path: string): Promise<Metadata> {
  const { web } = translators(await marketStrings(locale));
  return pageMetadata(locale, path, { title: web("metaTitle"), description: web("metaDescription") });
}

/**
 * The visitor's own pages: never listed, and never sent as the referrer, since an order's or an
 * invitation's address is its key.
 */
export async function privateMetadata(locale: Locale, page: "cart" | "checkout" | "orders" | "join" | "signIn" | "dataTitle"): Promise<Metadata> {
  const { t, web } = translators(await marketStrings(locale));
  return { title: page === "orders" || page === "signIn" || page === "dataTitle" ? web(page) : t(`${page}.title`), robots: { index: false, follow: false }, referrer: "no-referrer" };
}
