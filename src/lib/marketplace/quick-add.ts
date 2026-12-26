import { type Href, router } from "expo-router";

import type { ListingCard } from "@/lib/server/marketplace/catalog";

import { isCartOnScreen } from "./cart-flight";

// What the quick add sheet (src/app/quick-add.tsx) opened from: its photo, name and price show at
// once, while the sizes and shops are read.
let opened: ListingCard | null = null;
let overCart = false;

export const quickAddCard = (slug: string) => (opened?.slug === slug ? opened : null);

/** The sheet was opened from the cart: its "View cart" only has to close. */
export const quickAddOverCart = () => overCart;

export function openQuickAdd(card: ListingCard) {
  opened = card;
  overCart = isCartOnScreen();
  router.push({ pathname: "/quick-add", params: { slug: card.slug } } as unknown as Href);
}

/** From a chat: this shop's own price and sizes, when it delivers to the buyer's city. */
export function openQuickAddFrom(slug: string, shop: string) {
  opened = null;
  overCart = false;
  router.push({ pathname: "/quick-add", params: { slug, shop } } as unknown as Href);
}
