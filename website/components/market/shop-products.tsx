"use client";

import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import { splitDeals } from "@neem/marketplace";
import { useState } from "react";

import { DealFlame } from "@/components/icons";
import type { Category } from "@/lib/data/marketplace";

import { useMarket } from "./context";
import { GRID } from "./parts";
import { ProductCard, ProductRail } from "./product-card";
import { Scroller } from "./scroller";

/** What a shop sells: its deals, then the rest, by category when it has several. */
export function ShopProducts({ products, categories }: { products: ListingCard[]; categories: Category[] }) {
  const { t } = useMarket();
  const [category, setCategory] = useState<string | null>(null);
  const { deals, others } = splitDeals(products);
  // "All" leaves out the deals just above it; a category shows everything in it.
  const shown = category ? products.filter((product) => product.categoryId === category) : others;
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
  const rest = (
    <section className="mt-7 min-w-0">
      <h2 className="flex items-baseline gap-2.5 text-[20px] font-semibold text-heading sm:text-[22px]">
        {t(deals.length > 0 && !category ? "shopPage.otherProducts" : "shopPage.products")}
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
            <ProductCard key={product.slug} product={product} hideShop preload={deals.length === 0 && index < 6} />
          ))}
        </div>
      )}
    </section>
  );
  if (deals.length === 0) return rest;
  return (
    <>
      <section className="mt-7 min-w-0">
        <h2 className="mb-2 flex items-center gap-2 text-[20px] font-semibold text-heading sm:text-[22px]">
          <DealFlame size={20} />
          {t("explore.deals")}
        </h2>
        <ProductRail products={deals} hideShop />
      </section>
      {others.length > 0 && rest}
    </>
  );
}
