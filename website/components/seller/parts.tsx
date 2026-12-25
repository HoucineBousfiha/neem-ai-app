"use client";

import { useEffect } from "react";

import { imageKitUrl } from "@/lib/imagekit";
import type { Locale } from "@/lib/i18n";
import type { OrderStatus } from "@/neem/shared/marketplace/order-status";
import type { ReturnStatus } from "@/neem/shared/marketplace/returns";

import { useSeller } from "./seller-context";

// Pieces the seller sections share: status pills, product thumbnails, dates, the banner that says how
// an action went (the website's in-page alert: success fades, an error stays with its next step).

const tag = (locale: Locale) => (locale === "ar" ? "ar-u-nu-latn" : locale === "fr" ? "fr-FR" : "en-GB");

/** "24 Dec, 14:05" in the page's language (Latin digits in Arabic, as in the app). */
export const formatWhen = (iso: string, locale: Locale) =>
  new Date(iso).toLocaleString(tag(locale), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "24 Dec". */
export const formatDay = (iso: string, locale: Locale) => new Date(iso).toLocaleDateString(tag(locale), { day: "numeric", month: "short" });

export const isClosed = (status: OrderStatus) => status === "cancelled" || status === "rejected" || status === "returned";

const PILL = { neutral: "bg-surface-muted text-foreground-muted", good: "bg-highlight text-heading", bad: "bg-danger/10 text-danger", warn: "bg-accent/20 text-heading" };

export function Pill({ tone = "neutral", children }: { tone?: keyof typeof PILL; children: React.ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${PILL[tone]}`}>{children}</span>;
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

/** The product's ImageKit photo, or a quiet leaf when it has none. */
export function Thumb({ imagePath, size = 48 }: { imagePath: string | null; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-surface-muted" style={{ width: size, height: size }}>
      {imagePath ? (
        // ImageKit sizes it: opened as it is, not through the site's image loader.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageKitUrl(imagePath, { width: size * 2 })} alt="" className="size-full object-contain" />
      ) : (
        <svg viewBox="0 0 24 24" width={size * 0.42} height={size * 0.42} aria-hidden="true" className="text-mark">
          <path fill="currentColor" d="M12 2.5c4.6 3 7 6.6 7 10.4a7 7 0 0 1-14 0c0-3.8 2.4-7.4 7-10.4Zm0 3.1c-3.1 2.3-4.6 4.8-4.6 7.3a4.6 4.6 0 0 0 9.2 0c0-2.5-1.5-5-4.6-7.3Z" />
        </svg>
      )}
    </span>
  );
}

export type Flash = { tone: "good" | "bad"; text: string; body?: string; id: number; action?: { label: string; run: () => void } } | null;

/** How the last action went, at the top of the section; a success fades after a few seconds. */
export function FlashBanner({ flash, onDone }: { flash: Flash; onDone: () => void }) {
  const { w } = useSeller();
  useEffect(() => {
    if (flash?.tone !== "good") return;
    const timer = setTimeout(onDone, 5000);
    return () => clearTimeout(timer);
  }, [flash, onDone]);
  if (!flash) return null;
  return (
    <div
      role={flash.tone === "bad" ? "alert" : "status"}
      className={`flex items-center justify-between gap-4 rounded-[16px] px-4 py-3 text-[14px] ${flash.tone === "good" ? "bg-highlight text-heading" : "bg-danger/10 text-danger"}`}>
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{flash.text}</span>
        {flash.body && <span className="opacity-90">{flash.body}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-3">
        {flash.action && (
          <button type="button" onClick={flash.action.run} className="font-semibold underline-offset-2 hover:underline">
            {flash.action.label}
          </button>
        )}
        <button type="button" onClick={onDone} className="text-[13px] opacity-70 hover:opacity-100">
          {w.dismiss}
        </button>
      </span>
    </div>
  );
}

export function PageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-[24px] font-semibold leading-tight text-heading">{title}</h1>
      <p className="text-[14.5px] text-foreground-muted">{intro}</p>
    </header>
  );
}

export function LoadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useSeller();
  return (
    <div className="flex flex-col items-start border border-line bg-surface gap-3 rounded-xl p-6">
      <p className="text-[14.5px] text-foreground-muted">{text}</p>
      <button type="button" onClick={onRetry} className="btn-primary rounded-full px-5 py-2.5 text-[14px] font-semibold">
        {t("market.myShop.tryAgain")}
      </button>
    </div>
  );
}
