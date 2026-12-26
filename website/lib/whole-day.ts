import type { Locale } from "./i18n";

/** "3 Jan", of a whole day ("2027-01-03") wherever the reader is; Latin digits in Arabic, as in the app. */
export const wholeDay = (day: string, locale: Locale) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
