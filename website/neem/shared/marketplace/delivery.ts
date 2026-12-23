// Copied from src/shared/marketplace/delivery.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Delivery fees: each shop lists the cities it ships to, with a fee for each and an optional
// threshold above which delivery is free (PLAN.md 7.2). Pure.

import type { Centimes } from "./money.ts";

export type DeliveryZone = {
  cityId: string;
  fee: Centimes;
  /** Free delivery when the shop's subtotal reaches this amount; null for never. */
  freeOver: Centimes | null;
  /** Typical days to deliver, as the shop states it; null when not given. */
  etaDays: number | null;
};

export type DeliveryQuote =
  | { delivers: true; fee: Centimes; free: boolean; etaDays: number | null }
  | { delivers: false };

/** What delivering a shop's subtotal to a city costs, or that the shop doesn't deliver there. */
export function quoteDelivery(zones: readonly DeliveryZone[], cityId: string, subtotal: Centimes): DeliveryQuote {
  const zone = zones.find((candidate) => candidate.cityId === cityId);
  if (!zone) return { delivers: false };
  const free = zone.freeOver !== null && subtotal >= zone.freeOver;
  return { delivers: true, fee: free ? 0 : zone.fee, free, etaDays: zone.etaDays };
}
