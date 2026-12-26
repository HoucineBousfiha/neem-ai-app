// Copied from src/shared/marketplace/sales.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A shop's sales over time (PLAN.md 7.6, seller analytics): which periods it can look at, the bars
// of the chart, how a period compares with the one before, and why orders were lost. Pure: the
// server counts, the app and the website draw the same thing.

import { SHOP_DECLINE_REASONS } from "./seller-orders.ts";

/** Days are Morocco's, wherever the server or the seller is. */
export const SALES_TIME_ZONE = "Africa/Casablanca";

/** Ending today: 7 or 30 bars of a day, 13 of a week (three months). */
export const SALES_PERIODS = ["week", "month", "quarter"] as const;
export type SalesPeriod = (typeof SALES_PERIODS)[number];
export const PERIOD_DAYS: Record<SalesPeriod, number> = { week: 7, month: 30, quarter: 91 };
const BAR_DAYS: Record<SalesPeriod, number> = { week: 1, month: 1, quarter: 7 };

export const isSalesPeriod = (value: unknown): value is SalesPeriod => SALES_PERIODS.includes(value as SalesPeriod);

const DAY_MS = 24 * 60 * 60 * 1000;
/** "2026-12-26" moved by whole days. */
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** First and last day of the period ending `today`, and of the one just before, as long. */
export function periodRange(period: SalesPeriod, today: string) {
  const from = addDays(today, 1 - PERIOD_DAYS[period]);
  return { from, to: today, beforeFrom: addDays(from, -PERIOD_DAYS[period]), beforeTo: addDays(from, -1) };
}

/** One bar: its first day, what was sold (centimes) and in how many orders. */
export type SalesBar = { day: string; amount: number; orders: number };

/** The period's bars, oldest first, the empty ones too. */
export function salesBars(period: SalesPeriod, today: string, days: readonly SalesBar[]): SalesBar[] {
  const { from } = periodRange(period, today);
  const size = BAR_DAYS[period];
  const bars = Array.from({ length: PERIOD_DAYS[period] / size }, (_, index) => ({ day: addDays(from, index * size), amount: 0, orders: 0 }));
  for (const { day, amount, orders } of days) {
    const bar = bars[Math.floor((Date.parse(day) - Date.parse(from)) / DAY_MS / size)];
    if (!bar) continue;
    bar.amount += amount;
    bar.orders += orders;
  }
  return bars;
}

/** The highest bar's place, null when nothing was sold. The latest one wins a tie. */
export const bestBar = (bars: readonly SalesBar[]): number | null =>
  bars.reduce<number | null>((best, bar, index) => (bar.amount > 0 && bar.amount >= (best === null ? 0 : bars[best]!.amount) ? index : best), null);

/** Whole percent more (or less, negative) than before; null when there was nothing to compare with. */
export const changePercent = (now: number, before: number): number | null => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/** A round amount of dirhams (in centimes) at or above the highest bar: the chart's top line. */
export function chartTop(max: number): number {
  const dirhams = Math.max(max / 100, 10);
  const step = 10 ** Math.floor(Math.log10(dirhams));
  return ([1, 2, 4, 6, 8, 10].find((times) => times * step >= dirhams) ?? 10) * step * 100;
}

/** Why an order closed without a sale: the shop's own reasons, then the others. */
export const LOST_REASONS = [...SHOP_DECLINE_REASONS, "timeout", "buyer", "neem", "refused", "returned"] as const;
export type LostReason = (typeof LOST_REASONS)[number];

export function lostReason(order: { status: string; reason: string | null; delivered: boolean }): LostReason {
  if (order.status === "returned") return order.delivered ? "returned" : "refused";
  const known = LOST_REASONS.find((reason) => reason === order.reason);
  // Closed by an admin: the reason isn't one of the shop's.
  return known ?? "neem";
}

export type LostCount = { reason: LostReason; count: number };
export type SoldProduct = { name: string; brand: string; imagePath: string | null; icon: string | null; units: number; amount: number };

/** `GET /api/my-shop/sales?period=`. Amounts in centimes, products only: delivery fees aren't sales. */
export type ShopSales = {
  from: string;
  to: string;
  /** Delivered, less what was sent back and refunded. */
  sold: { amount: number; orders: number };
  before: { from: string; to: string; amount: number; orders: number };
  /** Every order placed in the period, wherever it stands. */
  received: number;
  bars: SalesBar[];
  /** The products that brought in the most. */
  best: SoldProduct[];
  /** Orders closed in the period without a sale, the most frequent reason first. */
  lost: LostCount[];
};
