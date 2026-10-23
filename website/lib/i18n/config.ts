// The site's languages. English lives at the root (/, /blog, /privacy: the app links there); French
// and Arabic under their prefix (/fr, /ar/blog…), with the same paths after it.

export const LOCALES = ["en", "fr", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
/** The languages with a URL prefix. */
export const PREFIXED = ["fr", "ar"] as const satisfies readonly Locale[];

export const isLocale = (value: unknown): value is Locale => (LOCALES as readonly unknown[]).includes(value);
export const dirOf = (locale: Locale) => (locale === "ar" ? "rtl" : "ltr");

/** Names of the languages in themselves, for the language menu. */
export const LANGUAGE_NAMES: Record<Locale, string> = { en: "English", fr: "Français", ar: "العربية" };

/** Open Graph locale codes. */
export const OG_LOCALES: Record<Locale, string> = { en: "en_US", fr: "fr_FR", ar: "ar_AR" };

/** A site path ("/", "/blog", "/#faq") in a language. */
export function localeHref(locale: Locale, path: string) {
  if (locale === "en") return path;
  if (path === "/") return `/${locale}`;
  if (path.startsWith("/#")) return `/${locale}${path.slice(1)}`;
  return `/${locale}${path}`;
}

/** The language-free path of a URL path ("/fr/blog/x" → "/blog/x"). */
export function stripLocale(pathname: string) {
  const match = pathname.match(/^\/(fr|ar)(?=\/|$)/);
  if (!match) return pathname || "/";
  return pathname.slice(match[0].length) || "/";
}

/** The language a URL path is in. */
export function localeOf(pathname: string): Locale {
  const match = pathname.match(/^\/(fr|ar)(?=\/|$)/);
  return match ? (match[1] as Locale) : "en";
}

/** hreflang alternates for a language-free path, for page metadata: the languages the page exists in. */
export function alternates(locale: Locale, path: string, available: readonly Locale[] = LOCALES) {
  return {
    canonical: localeHref(locale, path),
    languages: {
      ...Object.fromEntries(available.map((l) => [l, localeHref(l, path)])),
      ...(available.includes("en") && { "x-default": path }),
    },
  };
}

/** Dates as the language writes them ("23 October 2026", "23 octobre 2026", "23 أكتوبر 2026"). */
export function formatDate(locale: Locale, iso: string) {
  // Latin digits in Arabic too, as the app shows them.
  const tag = locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB";
  return new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}
