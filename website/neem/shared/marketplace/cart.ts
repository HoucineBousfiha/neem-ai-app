// Copied from src/shared/marketplace/cart.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// One checkout, split into one order per shop (PLAN.md 7.2). The server prices the cart from the
// database every time (never from prices the app sent); this module turns those rows into the
// orders to create, or the reasons the cart can't be ordered yet. Pure.

import { type DeliveryZone, quoteDelivery } from "./delivery.ts";
import { type Centimes, sum } from "./money.ts";

/** Most units of one variant in one order: enough for gifts, stops typos like 100. */
export const MAX_QUANTITY_PER_LINE = 10;

export type CartLine = { offerVariantId: string; quantity: number };

/** A line as the server found it in the database. */
export type PricedLine = {
  offerVariantId: string;
  shopId: string;
  quantity: number;
  unitPrice: Centimes;
  /** Units the shop can still sell (stock minus what open orders reserve). */
  available: number;
  /** The offer is live, its product published and its shop approved and not suspended. */
  purchasable: boolean;
};

export type ShopDelivery = { shopId: string; zones: readonly DeliveryZone[] };

export type LineProblem =
  | { offerVariantId: string; problem: "unavailable" }
  | { offerVariantId: string; problem: "out_of_stock" }
  | { offerVariantId: string; problem: "not_enough_stock"; available: number }
  | { offerVariantId: string; problem: "invalid_quantity" };

export type ShopProblem = { shopId: string; problem: "no_delivery_to_city" };

export type OrderDraft = {
  shopId: string;
  lines: { offerVariantId: string; quantity: number; unitPrice: Centimes; lineTotal: Centimes }[];
  subtotal: Centimes;
  deliveryFee: Centimes;
  freeDelivery: boolean;
  etaDays: number | null;
  total: Centimes;
};

export type CartSplit = {
  orders: OrderDraft[];
  lineProblems: LineProblem[];
  shopProblems: ShopProblem[];
  /** Everything the buyer pays across every order (cash on delivery, order by order). */
  grandTotal: Centimes;
  /** True when there is something to order and nothing stands in the way. */
  orderable: boolean;
};

export const isValidQuantity = (quantity: unknown): quantity is number =>
  typeof quantity === "number" && Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY_PER_LINE;

/**
 * Adds a line to a cart or raises its quantity, capped at MAX_QUANTITY_PER_LINE. The cart keeps
 * the order lines were first added in.
 */
export function addToCart(cart: readonly CartLine[], offerVariantId: string, quantity = 1): CartLine[] {
  const existing = cart.find((line) => line.offerVariantId === offerVariantId);
  if (!existing) return [...cart, { offerVariantId, quantity: Math.min(Math.max(1, quantity), MAX_QUANTITY_PER_LINE) }];
  return cart.map((line) =>
    line.offerVariantId === offerVariantId ? { ...line, quantity: Math.min(line.quantity + quantity, MAX_QUANTITY_PER_LINE) } : line,
  );
}

/** Sets a line's quantity; 0 or less removes it. */
export function setQuantity(cart: readonly CartLine[], offerVariantId: string, quantity: number): CartLine[] {
  if (quantity <= 0) return cart.filter((line) => line.offerVariantId !== offerVariantId);
  return cart.map((line) => (line.offerVariantId === offerVariantId ? { ...line, quantity: Math.min(quantity, MAX_QUANTITY_PER_LINE) } : line));
}

/**
 * Merges a guest cart into an account's cart at sign-in: quantities add up (capped), and lines
 * only one side has are kept. The account's lines come first.
 */
export function mergeCarts(account: readonly CartLine[], guest: readonly CartLine[]): CartLine[] {
  return guest.reduce<CartLine[]>((merged, line) => addToCart(merged, line.offerVariantId, line.quantity), [...account]);
}

/**
 * Splits priced lines into one order per shop (shops in the order their first line appears), with
 * each shop's delivery fee for the buyer's city.
 */
export function splitCart(lines: readonly PricedLine[], deliveries: readonly ShopDelivery[], cityId: string): CartSplit {
  const lineProblems: LineProblem[] = [];
  const byShop = new Map<string, PricedLine[]>();

  for (const line of lines) {
    if (!isValidQuantity(line.quantity)) lineProblems.push({ offerVariantId: line.offerVariantId, problem: "invalid_quantity" });
    else if (!line.purchasable) lineProblems.push({ offerVariantId: line.offerVariantId, problem: "unavailable" });
    else if (line.available <= 0) lineProblems.push({ offerVariantId: line.offerVariantId, problem: "out_of_stock" });
    else if (line.quantity > line.available)
      lineProblems.push({ offerVariantId: line.offerVariantId, problem: "not_enough_stock", available: line.available });
    const shopLines = byShop.get(line.shopId) ?? [];
    shopLines.push(line);
    byShop.set(line.shopId, shopLines);
  }

  const shopProblems: ShopProblem[] = [];
  const orders: OrderDraft[] = [];
  for (const [shopId, shopLines] of byShop) {
    const draftLines = shopLines.map((line) => ({
      offerVariantId: line.offerVariantId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.unitPrice * line.quantity,
    }));
    const subtotal = sum(draftLines.map((line) => line.lineTotal));
    const zones = deliveries.find((delivery) => delivery.shopId === shopId)?.zones ?? [];
    const quote = quoteDelivery(zones, cityId, subtotal);
    if (!quote.delivers) {
      shopProblems.push({ shopId, problem: "no_delivery_to_city" });
      orders.push({ shopId, lines: draftLines, subtotal, deliveryFee: 0, freeDelivery: false, etaDays: null, total: subtotal });
      continue;
    }
    orders.push({
      shopId,
      lines: draftLines,
      subtotal,
      deliveryFee: quote.fee,
      freeDelivery: quote.free,
      etaDays: quote.etaDays,
      total: subtotal + quote.fee,
    });
  }

  return {
    orders,
    lineProblems,
    shopProblems,
    grandTotal: sum(orders.map((order) => order.total)),
    orderable: orders.length > 0 && lineProblems.length === 0 && shopProblems.length === 0,
  };
}
