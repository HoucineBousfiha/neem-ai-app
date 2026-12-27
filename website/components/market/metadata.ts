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
const PRIVATE = {
  cart: "cart.title",
  checkout: "checkout.title",
  join: "join.title",
  profile: "profile.title",
  favorites: "favorites.title",
  history: "history.title",
  messages: "chat.title",
  notifications: "home.notifications",
  settings: "settings.title",
  simulate: "simulate.title",
  routine: "profile.routine",
} as const;

export async function privateMetadata(locale: Locale, page: keyof typeof PRIVATE | "orders" | "signIn" | "dataTitle" | "tryTitle"): Promise<Metadata> {
  const { t, web } = translators(await marketStrings(locale));
  return { title: page === "orders" || page === "signIn" || page === "dataTitle" || page === "tryTitle" ? web(page) : t(PRIVATE[page]), robots: { index: false, follow: false }, referrer: "no-referrer" };
}
