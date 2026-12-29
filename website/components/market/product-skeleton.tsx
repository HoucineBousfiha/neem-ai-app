"use client";

import { formatMad } from "@neem/marketplace";
import { usePathname } from "next/navigation";

import { useMarket } from "./context";
import { CARD, PAGE, ProductImage, Skeleton } from "./parts";
import { CARD_PHOTO } from "./product-card";
import { openedAt } from "./product-link";

/**
 * A product's page until it is read. Opened from a card, the photo, name and price it showed are there
 * from the first frame, where the page has them.
 */
export function ProductSkeleton() {
  const { locale } = useMarket();
  const card = openedAt(usePathname());
  return (
    <div className={PAGE} aria-busy="true">
      <Skeleton className="mb-4 h-5 w-40" />
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1.36fr)_minmax(380px,1fr)] lg:gap-8">
        {card ? (
          // The small photos stand beside the large one on a computer (`Gallery`).
          <div className={card.photoCount > 1 ? "min-w-0 lg:ps-[88px]" : "min-w-0"}>
            <div className={`relative -mx-4 overflow-hidden sm:mx-0 sm:rounded-xl sm:border sm:border-line ${card.imagePath ? "aspect-square" : "h-[260px] md:h-[420px]"}`}>
              <ProductImage path={card.imagePath} icon={card.icon} sizes={CARD_PHOTO} preload contain />
            </div>
          </div>
        ) : (
          <Skeleton className="-mx-4 aspect-square rounded-none sm:mx-0 sm:rounded-xl" />
        )}
        <div className={`${CARD} h-fit space-y-4 p-5`}>
          {card ? (
            <div>
              <p className="text-[14px] font-medium text-mark">{card.brand}</p>
              <h1 className="mt-1 text-[22px] leading-snug font-semibold text-heading lg:text-[26px] rtl:text-right" dir="auto">
                {card.name}
              </h1>
              {/* The page opens on one size; with several, its price may not be the card's. */}
              {card.sizeCount > 1 ? <Skeleton className="mt-4 h-8 w-36" /> : <p className="mt-4 text-[28px] font-semibold text-heading">{formatMad(card.price, locale)}</p>}
            </div>
          ) : (
            <>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-4/5" />
              <Skeleton className="h-8 w-36" />
            </>
          )}
          <Skeleton className="h-11 w-48" />
          <Skeleton className="h-12 rounded-full" />
        </div>
      </div>
    </div>
  );
}
