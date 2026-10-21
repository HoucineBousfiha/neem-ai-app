import type { TFunction } from "i18next";

import i18n from "@/i18n";
import { categoryUsagePlan } from "@/lib/routine-schedule";
import { isLegacySample, type Routine, routineImagePath } from "@/lib/routines";

/** Weeks start on Monday in Neem's pickers and on My Schedule. */
export const FIRST_WEEKDAY = 1;
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** The product category's name in the app language; an unknown category shows as stored. */
export function categoryName(category: string, t: TFunction) {
  const key = `productCategories.${category}`;
  return i18n.exists(key) ? t(key as "productCategories.serum") : category;
}

/** Brand and category, e.g. "The Ordinary · Serum". */
export function productDetails(product: { brand: string | null; category: string | null }, t: TFunction) {
  return [product.brand, product.category && categoryName(product.category, t)].filter(Boolean).join(" · ");
}

/** The product as the setup screen shows it, from a saved routine. */
export function routineProduct(routine: Routine) {
  return {
    productId: routine.productId,
    name: routine.productName,
    brand: routine.productBrand,
    category: routine.productCategory,
    label: routine.label ?? categoryUsagePlan(routine.productCategory),
    imagePath: routineImagePath(routine),
    photoUrl: routine.productPhotoUrl,
    // Only routines saved from the early placeholder; a scanned product without a catalog entry is real.
    sample: isLegacySample(routine),
  };
}
