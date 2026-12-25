import type { Locale } from "@/lib/i18n";

/** "23 Dec 2026" in the page's language (Western digits in Arabic, as in the app). The same on the server and in the browser. */
export const formatDay = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca" }).format(new Date(iso));
