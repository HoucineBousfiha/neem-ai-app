"use client";

import Link from "next/link";

import { useMarket } from "./context";

/** Explore's two lists: products, or the shops selling them (PLAN.md 7.16). The category stays from one to the other. */
export function ExploreTabs({ params, show }: { params: URLSearchParams; show: "products" | "shops" }) {
  const { t, href } = useMarket();
  const to = (tab: typeof show) => {
    const next = new URLSearchParams(tab === "shops" ? { show: tab } : undefined);
    for (const key of ["category", "deal", "all"]) if (params.get(key)) next.set(key, params.get(key)!);
    return `${href("/explore")}${next.size > 0 ? `?${next}` : ""}`;
  };
  return (
    <nav aria-label={`${t("shops.products")}, ${t("shops.shops")}`} className="mb-4 flex gap-6 border-b border-line sm:mb-5">
      {(["products", "shops"] as const).map((tab) => (
        <Link
          key={tab}
          href={to(tab)}
          scroll={false}
          aria-current={tab === show ? "page" : undefined}
          className={`-mb-px flex h-11 items-center border-b-[3px] text-[15.5px] ${tab === show ? "border-brand font-semibold text-heading" : "border-transparent font-medium text-foreground-muted hover:text-heading"}`}>
          {t(`shops.${tab}`)}
        </Link>
      ))}
    </nav>
  );
}
