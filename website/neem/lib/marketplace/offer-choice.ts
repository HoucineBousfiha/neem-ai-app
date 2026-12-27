// Copied from src/lib/marketplace/offer-choice.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
import type { ProductDetail, ProductOffer } from "@neem/lib/server/marketplace/catalog";

// Which size and which shop a product starts with, the same on its page and in the quick add sheet.

/**
 * The cheapest in-stock price of a size, or null when no shop has it: among the shops that deliver
 * here, the one the page then shows; among the others only when none does.
 */
export function bestPrice(offers: readonly ProductOffer[], variantId: string) {
  const stocked = offers.filter((offer) => offer.variants.some((variant) => variant.variantId === variantId && variant.inStock));
  const here = stocked.filter((offer) => canSell(offer, variantId));
  const prices = (here.length > 0 ? here : stocked).map((offer) => priceOf(offer, variantId));
  return prices.length > 0 ? Math.min(...prices) : null;
}

/** Whether a shop can send this size to the buyer's city. */
export const canSell = (offer: ProductOffer, variantId: string) =>
  offer.delivery?.delivers !== false && offer.variants.some((variant) => variant.variantId === variantId && variant.inStock);

const priceOf = (offer: ProductOffer, variantId: string) => offer.variants.find((variant) => variant.variantId === variantId)?.price ?? Infinity;

/** The shops that can sell this size here, the cheapest for this size first. */
export const sellersOf = (product: Pick<ProductDetail, "offers">, variantId: string) =>
  product.offers.filter((offer) => canSell(offer, variantId)).sort((a, b) => priceOf(a, variantId) - priceOf(b, variantId));

/**
 * The shop whose price shows when none of them delivers here: the cheapest with this size in stock.
 * Null when one does, or when nobody has it.
 */
export const awaySeller = (product: Pick<ProductDetail, "offers">, variantId: string) =>
  sellersOf(product, variantId).length > 0
    ? null
    : (product.offers
        .filter((offer) => offer.variants.some((variant) => variant.variantId === variantId && variant.inStock))
        .sort((a, b) => priceOf(a, variantId) - priceOf(b, variantId))[0] ?? null);

/** Every city some shop sends this size to, in the order of the offers. */
export const citiesSelling = (product: Pick<ProductDetail, "offers">, variantId: string) => [
  ...new Set(product.offers.filter((offer) => offer.variants.some((variant) => variant.variantId === variantId && variant.inStock)).flatMap((offer) => offer.cities)),
];

/** The size to show first: the one a card offered, else the first a shop can send here, else has in stock. */
export function firstSize(product: Pick<ProductDetail, "variants" | "offers">, offerVariantId?: string) {
  const carded = product.offers.flatMap((offer) => offer.variants).find((variant) => variant.offerVariantId === offerVariantId && variant.inStock);
  return (
    carded?.variantId ??
    product.variants.find((variant) => sellersOf(product, variant.id).length > 0)?.id ??
    product.variants.find((variant) => bestPrice(product.offers, variant.id) !== null)?.id ??
    product.variants[0]?.id ??
    null
  );
}
