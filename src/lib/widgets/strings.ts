import ar from "@/i18n/locales/ar";
import en from "@/i18n/locales/en";
import fr from "@/i18n/locales/fr";
import type { DateKey } from "@/lib/routine-schedule";
import { readPreferences } from "@/lib/preferences";

// Widgets are drawn outside the app's React tree (Android draws them from a background task), so
// their words come straight from the locale files rather than through i18next, whose setup also
// applies the layout direction and may reload the app.

export type WidgetLanguage = "en" | "fr" | "ar";
export type WidgetStrings = typeof en.widgets;

const LOCALES = { en, fr, ar } as const;
const isLanguage = (value: unknown): value is WidgetLanguage => value === "en" || value === "fr" || value === "ar";

/** The app's language: the one picked in Neem, else the device's when Neem has it (as src/i18n does). */
export function widgetLanguage(): WidgetLanguage {
  const saved = readPreferences().language;
  if (isLanguage(saved)) return saved;
  const device = Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0];
  return isLanguage(device) ? device : "en";
}

export const widgetStrings = (language: WidgetLanguage): WidgetStrings => LOCALES[language].widgets;

/** Arabic lays widgets out right to left; the home screen itself may not be. */
export const isRtl = (language: WidgetLanguage) => language === "ar";

/** Fills `{{name}}` placeholders, like i18next interpolation. */
export const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values[key] ?? ""));

// Arabic keeps Latin digits, as elsewhere in the app.
const dateLocale = (language: WidgetLanguage) => (language === "ar" ? "ar-u-nu-latn" : language);

/** "Tue 21 Oct" for a local day. */
export const formatWidgetDay = (key: DateKey, language: WidgetLanguage) =>
  new Date(`${key}T12:00:00`).toLocaleDateString(dateLocale(language), { weekday: "short", day: "numeric", month: "short" });

/** "21 Oct 2026" for a timestamp. */
export const formatWidgetDate = (iso: string, language: WidgetLanguage) =>
  new Date(iso).toLocaleDateString(dateLocale(language), { day: "numeric", month: "short", year: "numeric" });
