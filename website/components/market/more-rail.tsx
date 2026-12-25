"use client";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";

import { useCartLines } from "@/lib/market/cart-store";

import { useMarket } from "./context";
import { ProductRail } from "./product-card";

/** "More to explore", without what is already in the cart. */
export function MoreRail({ products }: { products: ListingCard[] }) {
  const { web } = useMarket();
  const inCart = new Set(useCartLines().map((line) => line.offerVariantId));
  const shown = products.filter((product) => !inCart.has(product.offerVariantId)).slice(0, 12);
  if (shown.length === 0) return null;
  return (
    <section className="mt-12">
      <h2 className="mb-3.5 text-[20px] font-semibold text-heading sm:text-[22px]">{web("moreToExplore")}</h2>
      <ProductRail products={shown} />
    </section>
  );
}
