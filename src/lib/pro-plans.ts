import { currentLanguage } from "@/i18n";

/**
 * Neem Plus plans (PLAN.md: annual, recommended, plus monthly; no store trial). Products and prices
 * live in RevenueCat and the stores: the current offering's Annual and Monthly packages.
 */
export type PlanId = "yearly" | "monthly";

/** How much cheaper a year of the yearly plan is than twelve months of the monthly one, in percent. */
export function yearlySaving(yearlyPrice: number, monthlyPrice: number) {
  if (monthlyPrice <= 0) return 0;
  return Math.max(0, Math.round((1 - yearlyPrice / (monthlyPrice * 12)) * 100));
}

/** A store price in the app's language. Arabic keeps Latin digits, like the rest of the app. */
export function formatPrice(amount: number, currency: string) {
  const language = currentLanguage();
  const locale = language === "ar" ? "ar-u-nu-latn" : language;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
  } catch {
    // An unknown currency code: the amount alone is still better than nothing.
    return `${amount.toFixed(2)} ${currency}`;
  }
}
