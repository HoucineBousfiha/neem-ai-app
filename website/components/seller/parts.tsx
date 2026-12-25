"use client";

import { ProductImage, SECONDARY, TITLE } from "@/components/market/parts";
import type { Locale } from "@/lib/i18n";
import type { ListingState } from "@/neem/shared/marketplace/listing";
import type { OrderStatus } from "@/neem/shared/marketplace/order-status";
import type { ReturnStatus } from "@/neem/shared/marketplace/returns";

import { useSeller } from "./seller-context";

// Pieces the seller sections share: status pills, product thumbnails, dates, a page's head.

const tag = (locale: Locale) => (locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB");

/** "24 Dec, 14:05" in the page's language (Latin digits in Arabic, as in the app). */
export const formatWhen = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleString(tag(locale), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "24 Dec". */
export const formatDay = (iso: string, locale: Locale) => new Date(iso).toLocaleDateString(tag(locale), { day: "numeric", month: "short" });

export const isClosed = (status: OrderStatus) => status === "cancelled" || status === "rejected" || status === "returned";

const PILL = { neutral: "bg-surface-muted text-foreground-muted", good: "bg-highlight text-heading", bad: "bg-danger/10 text-danger", warn: "bg-accent/20 text-heading" };

export function Pill({ tone = "neutral", children }: { tone?: keyof typeof PILL; children: React.ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${PILL[tone]}`}>{children}</span>;
}

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  const { t } = useSeller();
  return <Pill tone={isClosed(status) ? "bad" : status === "delivered" ? "good" : "neutral"}>{t(`market.orders.status.${status}`)}</Pill>;
}

export function ReturnStatusPill({ status }: { status: ReturnStatus }) {
  const { t } = useSeller();
  const tone = status === "refused" || status === "disputed" ? "warn" : status === "refunded" || status === "resolved_shop" ? "neutral" : "good";
  return <Pill tone={tone}>{t(`market.returns.status.${status}`)}</Pill>;
}

export function ListingStatePill({ state }: { state: ListingState }) {
  const { t } = useSeller();
  return <Pill tone={state === "live" ? "good" : state === "rejected" || state === "hidden" ? "bad" : state === "sold_out" ? "warn" : "neutral"}>{t(`market.listing.state.${state}`)}</Pill>;
}

/** The product's photo, or its category's icon; `photo` is one just chosen, still on this computer. */
export function Thumb({ imagePath, icon = null, photo, size = 48 }: { imagePath: string | null; icon?: string | null; photo?: string; size?: number }) {
  return (
    <span className="block shrink-0 overflow-hidden rounded-lg" style={{ width: size, height: size }}>
      {photo ? (
        // A photo of this browser, not on ImageKit yet.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        <ProductImage path={imagePath} icon={icon} sizes={`${size}px`} />
      )}
    </span>
  );
}

export function PageHeader({ title, intro, children }: { title: string; intro: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className={TITLE}>{title}</h1>
        <p className="mt-1.5 text-[15px] text-foreground-muted">{intro}</p>
      </div>
      {children}
    </header>
  );
}

export function LoadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useSeller();
  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border border-line bg-surface p-6">
      <p className="text-[15px] text-foreground-muted">{text}</p>
      <button type="button" onClick={onRetry} className={SECONDARY}>
        {t("market.myShop.tryAgain")}
      </button>
    </div>
  );
}
