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

const NBSP = "\u00A0";

/**
 * The Moroccan way, as on price tags in Morocco: a space between thousands, a comma before the
 * centimes, always two decimals: "149,00 MAD", "1 250,50 MAD". Same digits in every language (Latin,
 * Arabic included); Arabic writes the dirham out: "149,00 درهم". The spaces are no-break, so a price
 * never wraps onto two lines.
 */
export function formatMad(centimes: Centimes, locale: "en" | "fr" | "ar" = "en"): string {
  const negative = centimes < 0;
  const abs = Math.round(Math.abs(centimes));
  const dirhams = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const cents = String(abs % 100).padStart(2, "0");
  const number = `${negative ? "-" : ""}${dirhams},${cents}`;
  return `${number}${NBSP}${locale === "ar" ? "درهم" : CURRENCY}`;
}

export const sum = (amounts: readonly Centimes[]): Centimes => amounts.reduce((total, amount) => total + amount, 0);
