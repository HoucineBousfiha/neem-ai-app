import type { Metadata, Viewport } from "next";

import { site } from "@/lib/site";

import { alternates, getDict, type Locale, localeHref, OG_LOCALES } from ".";

/** The site-wide metadata of a language (each page adds its own title and alternates). */
export function rootMetadata(locale: Locale): Metadata {
  const t = getDict(locale).meta;
  return {
    metadataBase: new URL(site.url),
    title: { default: t.title, template: "%s · Neem" },
    description: t.description,
    applicationName: "Neem",
    openGraph: { type: "website", siteName: "Neem", title: t.title, description: t.ogDescription, locale: OG_LOCALES[locale] },
  };
}

/**
 * A page's metadata in a language: its title and description, and the canonical URL with the same
 * page in the other languages (hreflang). `path` is the language-free path ("/", "/privacy").
 */
export function pageMetadata(locale: Locale, path: string, page: Metadata = {}, available?: readonly Locale[]): Metadata {
  const { title, description, openGraph, alternates: extra, ...rest } = page;
  const ogTitle = typeof title === "string" ? `${title} · Neem` : title && "absolute" in title ? title.absolute : undefined;
  return {
    ...(title && { title }),
    ...(description && { description }),
    alternates: { ...alternates(locale, path, available), ...extra },
    ...rest,
    openGraph: {
      type: "website",
      siteName: "Neem",
      locale: OG_LOCALES[locale],
      url: localeHref(locale, path),
      ...(ogTitle && { title: ogTitle }),
      ...(description && { description }),
      ...openGraph,
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F2E8" },
    { media: "(prefers-color-scheme: dark)", color: "#0B110E" },
  ],
};
