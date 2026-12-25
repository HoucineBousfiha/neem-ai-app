// Copied from src/lib/marketplace/offer-choice.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
import type { ProductDetail, ProductOffer } from "@neem/lib/server/marketplace/catalog";

// Which size and which shop a product starts with, the same on its page and in the quick add sheet.

/** The cheapest in-stock price of a size across the shops, or null when no shop has it. */
export function bestPrice(offers: readonly ProductOffer[], variantId: string) {
  const prices = offers.flatMap((offer) => offer.variants.filter((variant) => variant.variantId === variantId && variant.inStock).map((variant) => variant.price));
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** Whether a shop can send this size to the buyer's city. */
export const canSell = (offer: ProductOffer, variantId: string) =>
  offer.delivery?.delivers !== false && offer.variants.some((variant) => variant.variantId === variantId && variant.inStock);

const priceOf = (offer: ProductOffer, variantId: string) => offer.variants.find((variant) => variant.variantId === variantId)?.price ?? Infinity;

/** The shops that can sell this size here, the cheapest for this size first. */
export const sellersOf = (product: Pick<ProductDetail, "offers">, variantId: string) =>
  product.offers.filter((offer) => canSell(offer, variantId)).sort((a, b) => priceOf(a, variantId) - priceOf(b, variantId));

/** The size to show first: the one a card offered, else the first a shop has in stock. */
export function firstSize(product: Pick<ProductDetail, "variants" | "offers">, offerVariantId?: string) {
  const carded = product.offers.flatMap((offer) => offer.variants).find((variant) => variant.offerVariantId === offerVariantId && variant.inStock);
  return carded?.variantId ?? product.variants.find((variant) => bestPrice(product.offers, variant.id) !== null)?.id ?? product.variants[0]?.id ?? null;
}
