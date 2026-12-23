// Copied from src/shared/marketplace/localized.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Text the marketplace stores in each language (category names, product descriptions). Pure.

export const MARKET_LOCALES = ["en", "fr", "ar"] as const;
export type MarketLocale = (typeof MARKET_LOCALES)[number];

/** One text per language; any may be missing (a seller may write only French, for instance). */
export type LocalizedText = Partial<Record<MarketLocale, string>>;

/** Fallback order when the reader's language is missing: French is Morocco's most shared written language. */
const FALLBACK: Record<MarketLocale, readonly MarketLocale[]> = {
  en: ["en", "fr", "ar"],
  fr: ["fr", "en", "ar"],
  ar: ["ar", "fr", "en"],
};

/** The text in the reader's language, else the closest one there is, else "". */
export function pickLocalized(text: LocalizedText | null | undefined, locale: MarketLocale): string {
  if (!text) return "";
  for (const candidate of FALLBACK[locale]) {
    const value = text[candidate]?.trim();
    if (value) return value;
  }
  return "";
}

export const isMarketLocale = (value: unknown): value is MarketLocale => MARKET_LOCALES.includes(value as MarketLocale);
