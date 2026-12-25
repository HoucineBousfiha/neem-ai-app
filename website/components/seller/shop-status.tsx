"use client";

import { CARD, SECONDARY } from "@/components/market/parts";

import { useSeller, useShopData } from "./seller-context";

const KEY = { draft: "pending", pending: "pending", approved: "approved", rejected: "rejected", suspended: "suspended" } as const;

/** Where the shop stands with Neem and what to do about it; one that never reached Neem can be sent again. */
export function ShopStatus({ className = "", children }: { className?: string; children?: React.ReactNode }) {
  const { t } = useSeller();
  const { shop, unsent } = useShopData();
  if (!shop) return null;
  const key = KEY[shop.status];
  const dot = unsent || key === "suspended" || key === "rejected" ? "bg-danger" : key === "approved" ? "bg-mark" : "bg-accent";
  return (
    <section className={`${CARD} flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-6 ${className}`}>
      <div className="min-w-[min(100%,260px)] flex-1">
        <h2 className="flex items-center gap-2.5 text-[18px] font-semibold text-heading">
          <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot}`} />
          {unsent ? t("alerts.shopFailed") : t(`market.myShop.${key}Title`)}
        </h2>
        <p className="mt-1.5 max-w-[640px] text-[15px] leading-relaxed text-foreground-muted">
          {unsent ? t("alerts.offlineBody") : key === "rejected" ? <span dir="auto">{shop.reviewNote || t("market.myShop.rejectedNoNote")}</span> : t(`market.myShop.${key}Body`)}
        </p>
      </div>
      {unsent ? (
        <button type="button" onClick={unsent} className={SECONDARY}>
          {t("market.myShop.tryAgain")}
        </button>
      ) : (
        children
      )}
    </section>
  );
}
