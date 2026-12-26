"use client";

import type { ShopSummary } from "@neem/lib/server/marketplace/catalog";
import { pickLocalized } from "@neem/marketplace";
import Link from "next/link";

import { useMarket } from "../context";
import { CARD, RatingStar, ShopLogo } from "../parts";

/** Shops as cards that open them: name, city, rating. */
export function ShopCards({ shops }: { shops: ShopSummary[] }) {
  const { href, locale } = useMarket();
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {shops.map((shop) => (
        <li key={shop.slug}>
          <Link href={href(`/shops/${shop.slug}`)} className={`${CARD} flex h-full items-center gap-3.5 p-4 hover:border-mark/40`}>
            <ShopLogo name={shop.name} path={shop.logoPath} size={48} />
            <span className="min-w-0 flex-1">
              <span dir="auto" className="block truncate text-[15.5px] font-semibold text-heading rtl:text-right">
                {shop.name}
              </span>
              <span className="mt-0.5 flex items-center gap-2 text-[13px] text-foreground-muted">
                {shop.city && <span className="truncate">{pickLocalized(shop.city, locale)}</span>}
                {shop.ratingAvg !== null && (
                  <span className="flex shrink-0 items-center gap-1 font-medium text-foreground">
                    <RatingStar size={12} /> {(shop.ratingAvg / 100).toFixed(1)}
                  </span>
                )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
