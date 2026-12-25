"use client";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import { useState } from "react";

import type { Category } from "@/lib/data/marketplace";

import { useMarket } from "./context";
import { GRID } from "./parts";
import { ProductCard } from "./product-card";
import { Scroller } from "./scroller";

/** What a shop sells, by category when it has several. */
export function ShopProducts({ products, categories }: { products: ListingCard[]; categories: Category[] }) {
  const { t } = useMarket();
  const [category, setCategory] = useState<string | null>(null);
  const shown = category ? products.filter((product) => product.categoryId === category) : products;
  const chip = (id: string | null, label: string) => (
    <button
      key={id ?? "all"}
      type="button"
      aria-pressed={category === id}
      onClick={() => setCategory(id)}
      className={`h-10 shrink-0 rounded-full border px-4 whitespace-nowrap text-[14px] font-medium ${category === id ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-heading hover:border-mark hover:bg-highlight"}`}>
      {label}
    </button>
  );
  return (
    <section className="mt-7 min-w-0">
      <h2 className="flex items-baseline gap-2.5 text-[20px] font-semibold text-heading sm:text-[22px]">
        {t("shopPage.products")}
        <span className="text-[15px] font-normal text-foreground-muted">{shown.length}</span>
      </h2>
      {categories.length > 1 && (
        <div className="sticky top-[var(--bar)] z-20 -mx-4 mt-1 bg-canvas px-4 py-2.5 sm:-mx-6 sm:px-6 ">
          <Scroller arrows="sm" className="gap-2">
            {chip(null, t("shopPage.all"))}
            {categories.map((entry) => chip(entry.id, entry.name))}
          </Scroller>
        </div>
      )}
      {products.length === 0 ? (
        <p className="mt-3 text-[15px] text-foreground-muted">{t("shopPage.noProducts")}</p>
      ) : (
        <div className={`mt-2 ${GRID}`}>
          {shown.map((product, index) => (
            <ProductCard key={product.slug} product={product} hideShop preload={index < 6} />
          ))}
        </div>
      )}
    </section>
  );
}
