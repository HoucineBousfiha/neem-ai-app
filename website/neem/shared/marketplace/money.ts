// Copied from src/shared/marketplace/money.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Marketplace money, shared by the Expo API, the app and the website. Pure: no database, no clock.
// Every amount is an integer number of centimes (1 MAD = 100 centimes), MAD only, so sums never
// drift the way floating-point dirhams would.

export const CURRENCY = "MAD";

/** A whole, non-negative number of centimes. */
export type Centimes = number;

export function isCentimes(value: unknown): value is Centimes {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** 149 MAD → 14900 centimes. Rounds to the nearest centime; throws on a negative or non-finite amount. */
export function fromMad(mad: number): Centimes {
  if (!Number.isFinite(mad) || mad < 0) throw new RangeError(`Invalid MAD amount: ${mad}`);
  return Math.round(mad * 100);
}

export const toMad = (centimes: Centimes) => centimes / 100;

/**
 * "149 MAD", "149,50 MAD" or "149.50 MAD": whole dirhams drop the decimals, as on the shelf.
 * Digits stay Latin in every language (prices in Morocco are written that way, Arabic included).
 */
export function formatMad(centimes: Centimes, locale: "en" | "fr" | "ar" = "en"): string {
  const whole = centimes % 100 === 0;
  const number = new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
    useGrouping: true,
  }).format(toMad(centimes));
  // Arabic writes the dirham out (Latin digits, as on Moroccan price tags); English and French use MAD.
  return locale === "ar" ? `${number} درهم` : `${number} ${CURRENCY}`;
}

export const sum = (amounts: readonly Centimes[]): Centimes => amounts.reduce((total, amount) => total + amount, 0);
