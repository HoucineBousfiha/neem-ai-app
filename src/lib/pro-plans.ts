import { currentLanguage } from "@/i18n";

export type PlanId = "yearly" | "monthly";

/**
 * Neem Pro plans. Mock prices until RevenueCat Offerings drive the paywall (PLAN.md: annual,
 * recommended, plus monthly; no store trial). Prices then come from the store, already localized.
 */
export const PRO_PLANS = {
  currency: "USD",
  yearly: { price: 39.99, months: 12 },
  monthly: { price: 5.99, months: 1 },
} as const;

/** How much cheaper the yearly plan is than twelve months of the monthly one, in percent. */
export const YEARLY_SAVING = Math.round((1 - PRO_PLANS.yearly.price / (PRO_PLANS.monthly.price * 12)) * 100);

/** A price in the app's language. Arabic keeps Latin digits, like the rest of the app. */
export function formatPrice(amount: number) {
  const language = currentLanguage();
  const locale = language === "ar" ? "ar-u-nu-latn" : language;
  return new Intl.NumberFormat(locale, { style: "currency", currency: PRO_PLANS.currency }).format(amount);
}
