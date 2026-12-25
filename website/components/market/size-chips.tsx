"use client";

import { bestPrice } from "@neem/lib/marketplace/offer-choice";
import type { ProductDetail } from "@neem/lib/server/marketplace/catalog";

import { useMarket } from "./context";

/** A product's sizes; one no shop has in stock is crossed out. */
export function SizeChips({ product, value, onPick }: { product: Pick<ProductDetail, "variants" | "offers">; value: string | null; onPick: (id: string) => void }) {
  const { t } = useMarket();
  return (
    <div role="radiogroup" aria-label={t("product.size")} className="flex flex-wrap gap-2">
      {product.variants.map((variant) => {
        const on = variant.id === value;
        const sold = bestPrice(product.offers, variant.id) === null;
        return (
          <button
            key={variant.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={sold ? `${variant.label}, ${t("product.outOfStock")}` : variant.label}
            onClick={() => onPick(variant.id)}
            className={`min-h-11 rounded-full border-[1.5px] px-4 text-[14.5px] font-medium ${on ? "border-mark bg-highlight text-heading" : "border-line bg-surface text-foreground hover:border-mark/60 hover:bg-surface-muted"} ${sold ? "text-foreground-muted line-through" : ""}`}>
            <bdi>{variant.label}</bdi>
          </button>
        );
      })}
    </div>
  );
}
