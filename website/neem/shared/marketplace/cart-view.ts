// Copied from src/shared/marketplace/cart-view.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A priced cart as the API answers it (POST marketplace/cart) and as a device shows it between two
// answers: its own quantities and lines at once, with the last prices read. Shared by the app and
// the website, so both show the same totals. Pure.

import { type CartLine, MAX_QUANTITY_PER_LINE } from "./cart.ts";
import { quoteDelivery } from "./delivery.ts";

export type CartLineProblem = "unavailable" | "out_of_stock" | "not_enough_stock" | null;

export type CartViewLine = {
  offerVariantId: string;
  quantity: number;
  product: { slug: string; name: string; brand: string; icon: string | null; imagePath: string | null };
  variantLabel: string;
  unitPrice: number;
  compareAtPrice: number | null;
  /** Units the shop can still sell (never more than MAX_QUANTITY_PER_LINE, which is all a line can hold). */
  available: number;
  problem: CartLineProblem;
};

export type CartViewShop = {
  shop: { slug: string; name: string; logoPath: string | null; verified: boolean };
  lines: CartViewLine[];
  subtotal: number;
  /** Delivery to the buyer's city for this shop's subtotal; `delivers: false` when it doesn't go there. */
  delivery:
    | { delivers: true; fee: number; free: boolean; etaDays: number | null; freeOver: number | null; baseFee: number }
    | { delivers: false };
  total: number;
};

export type CartView = {
  shops: CartViewShop[];
  /** Lines that point at nothing any more (an offer deleted): the app drops them. */
  gone: string[];
  itemCount: number;
  subtotal: number;
  deliveryTotal: number;
  grandTotal: number;
  /** Something to order and nothing in the way. */
  orderable: boolean;
};

export type LocalLine = CartViewLine & { lineTotal: number; max: number };
export type LocalShop = Omit<CartViewShop, "lines"> & { lines: LocalLine[] };
export type LocalCart = {
  shops: LocalShop[];
  itemCount: number;
  subtotal: number;
  deliveryTotal: number;
  grandTotal: number;
  orderable: boolean;
  /** Lines added since the last pricing, still being priced. */
  pending: number;
};

/** The priced cart, with the device's current quantities and lines (totals and delivery redone). */
export function localCart(view: CartView, lines: readonly CartLine[], cityId: string): LocalCart {
  const quantityOf = new Map(lines.map((line) => [line.offerVariantId, line.quantity]));
  const priced = new Set(view.shops.flatMap((shop) => shop.lines.map((line) => line.offerVariantId)));
  const shops: LocalShop[] = [];
  for (const shop of view.shops) {
    const shopLines: LocalLine[] = [];
    for (const line of shop.lines) {
      const quantity = quantityOf.get(line.offerVariantId);
      if (quantity === undefined) continue;
      const max = Math.max(1, Math.min(line.available, MAX_QUANTITY_PER_LINE));
      const problem =
        line.problem === "unavailable" || line.problem === "out_of_stock"
          ? line.problem
          : quantity > line.available
            ? "not_enough_stock"
            : null;
      shopLines.push({ ...line, quantity, problem, lineTotal: line.unitPrice * quantity, max });
    }
    if (shopLines.length === 0) continue;
    const subtotal = shopLines.reduce((total, line) => total + line.lineTotal, 0);
    const delivery: CartViewShop["delivery"] = shop.delivery.delivers
      ? (() => {
          const zone = { cityId, fee: shop.delivery.baseFee, freeOver: shop.delivery.freeOver, etaDays: shop.delivery.etaDays };
          const quote = quoteDelivery([zone], cityId, subtotal);
          return quote.delivers ? { ...shop.delivery, fee: quote.fee, free: quote.free } : { delivers: false };
        })()
      : { delivers: false };
    const fee = delivery.delivers ? delivery.fee : 0;
    shops.push({ ...shop, lines: shopLines, subtotal, delivery, total: subtotal + fee });
  }
  const all = shops.flatMap((shop) => shop.lines);
  const pending = lines.filter((line) => !priced.has(line.offerVariantId) && !view.gone.includes(line.offerVariantId)).length;
  return {
    shops,
    itemCount: all.reduce((total, line) => total + line.quantity, 0),
    subtotal: shops.reduce((total, shop) => total + shop.subtotal, 0),
    deliveryTotal: shops.reduce((total, shop) => total + (shop.delivery.delivers ? shop.delivery.fee : 0), 0),
    grandTotal: shops.reduce((total, shop) => total + shop.total, 0),
    orderable: shops.length > 0 && pending === 0 && all.every((line) => line.problem === null) && shops.every((shop) => shop.delivery.delivers),
    pending,
  };
}
