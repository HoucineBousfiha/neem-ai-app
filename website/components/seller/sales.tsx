"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { CARD, Skeleton } from "@/components/market/parts";
import { useLive } from "@/lib/live";
import { formatMad } from "@/neem/shared/marketplace/money";
import { bestBar, changePercent, chartTop, isSalesPeriod, type LostReason, SALES_PERIODS, type SalesPeriod, type ShopSales } from "@/neem/shared/marketplace/sales";
import { SHOP_DECLINE_REASONS, type ShopDeclineReason } from "@/neem/shared/marketplace/seller-orders";

import { formatDay, LoadFailed, PageHeader, Thumb } from "./parts";
import { useSeller, useShopData } from "./seller-context";

type Read = { sales?: ShopSales; failed?: boolean };

/**
 * How the shop is selling (PLAN.md 7.6), as in the app: the period against the one before, day by
 * day, what sells best, and why orders were lost. The period lives in the address.
 */
export function SellerSales() {
  const { t } = useSeller();
  const { api } = useShopData();
  const pathname = usePathname();
  const asked = useSearchParams().get("period");
  const period: SalesPeriod = isSalesPeriod(asked) ? asked : "month";
  const [reads, setReads] = useState<Partial<Record<SalesPeriod, Read>>>({});
  const load = useCallback(
    (which: SalesPeriod) =>
      api<ShopSales>(`my-shop/sales?period=${which}`)
        .then((sales) => setReads((all) => ({ ...all, [which]: { sales } })))
        .catch(() => setReads((all) => (all[which]?.sales ? all : { ...all, [which]: { failed: true } }))),
    [api],
  );
  useEffect(() => void load(period), [load, period]);
  useLive((change) => {
    if (change === null || (change.scope === "shop" && change.what === "orders")) void load(period);
  });
  const { sales, failed } = reads[period] ?? {};

  return (
    <div>
      <PageHeader title={t("market.sellerSales.title")} intro={t("market.sellerSales.hint")}>
        <div role="group" aria-label={t("market.sellerSales.periodLabel")} className="flex gap-2">
          {SALES_PERIODS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === period}
              onClick={() => window.history.replaceState(null, "", `${pathname}?period=${value}`)}
              className={`h-10 rounded-full border px-4 text-[14px] font-medium whitespace-nowrap ${value === period ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-heading hover:border-mark hover:bg-highlight"}`}>
              {t(`market.sellerSales.period.${value}`)}
            </button>
          ))}
        </div>
      </PageHeader>
      <div className="mt-6">
        {sales ? (
          <Sales key={period} sales={sales} period={period} />
        ) : failed ? (
          <LoadFailed
            text={t("market.sellerSales.loadFailed")}
            onRetry={() => {
              setReads((all) => ({ ...all, [period]: undefined }));
              void load(period);
            }}
          />
        ) : (
          <div aria-busy="true" className="space-y-4">
            <Skeleton className="h-[430px] rounded-xl" />
            <Skeleton className="h-[220px] rounded-xl" />
          </div>
        )}
      </div>
    </div>
  );
}

const isDeclineReason = (reason: LostReason): reason is ShopDeclineReason => (SHOP_DECLINE_REASONS as readonly string[]).includes(reason);

function Sales({ sales, period }: { sales: ShopSales; period: SalesPeriod }) {
  const { t, locale } = useSeller();
  const { sold, before } = sales;
  const change = changePercent(sold.amount, before.amount);
  const day = (value: string) => formatDay(`${value}T12:00:00`, locale);
  const facts = [
    { label: t("market.sellerSales.received"), value: String(sales.received) },
    { label: t("market.sellerSales.delivered"), value: String(sold.orders) },
    { label: t("market.sellerSales.average"), value: sold.orders > 0 ? formatMad(Math.round(sold.amount / sold.orders), locale) : "–" },
  ];
  return (
    <>
      <section className={`${CARD} p-4 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
          <div>
            <h2 className="text-[14px] font-medium text-foreground-muted">{t("market.sellerSales.sold")}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[32px] leading-tight font-semibold text-heading sm:text-[38px]">{formatMad(sold.amount, locale)}</span>
              {change !== null && (
                <span dir="ltr" className={`rounded-full px-2.5 py-0.5 text-[14px] font-semibold tabular-nums ${change > 0 ? "bg-highlight text-heading" : "bg-surface-muted text-foreground"}`}>
                  {`${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)}%`}
                </span>
              )}
            </p>
            <p className="mt-1.5 text-[14px] text-foreground-muted">{t("market.sellerSales.before", { amount: formatMad(before.amount, locale), range: `${day(before.from)} – ${day(before.to)}` })}</p>
          </div>
          <dl className="flex flex-wrap gap-x-10 gap-y-3 max-sm:w-full max-sm:flex-col">
            {facts.map((fact) => (
              <div key={fact.label} className="flex flex-col-reverse justify-end max-sm:flex-row-reverse max-sm:items-baseline max-sm:justify-between">
                <dd className="text-[20px] font-semibold text-heading tabular-nums max-sm:text-[16px]">{fact.value}</dd>
                <dt className="text-[14px] text-foreground-muted">{fact.label}</dt>
              </div>
            ))}
          </dl>
        </div>
        {sold.orders > 0 ? (
          <SalesChart sales={sales} period={period} day={day} />
        ) : (
          <div className="mt-6 border-t border-line pt-6">
            <p className="text-[17px] font-semibold text-heading">{t("market.sellerSales.emptyTitle")}</p>
            <p className="mt-1 text-[14.5px] text-foreground-muted">{t("market.sellerSales.emptyBody")}</p>
          </div>
        )}
      </section>
      <div className={`mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 ${sales.best.length > 0 ? "lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : ""}`}>
        {sales.best.length > 0 && (
          <section aria-labelledby="best">
            <Title id="best">{t("market.sellerSales.best")}</Title>
            <ol className={`${CARD} divide-y divide-line`}>
              {sales.best.map((product) => (
                <li key={`${product.brand} ${product.name}`} className="flex items-center gap-3.5 px-4 py-3 sm:px-5">
                  <Thumb imagePath={product.imagePath} icon={product.icon} size={52} />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="line-clamp-2 text-[15px] leading-snug font-semibold text-heading rtl:text-right">
                      {product.name}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] text-foreground-muted">{t("market.sellerSales.units", { count: product.units })}</span>
                  </span>
                  <span className="shrink-0 text-[15px] font-semibold text-heading tabular-nums">{formatMad(product.amount, locale)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        <section aria-labelledby="lost">
          <Title id="lost">{t("market.sellerSales.lost")}</Title>
          {sales.lost.length === 0 ? (
            <p className={`${CARD} px-5 py-4 text-[15px] text-foreground-muted`}>{t("market.sellerSales.lostNone")}</p>
          ) : (
            <ul className={`${CARD} divide-y divide-line`}>
              {sales.lost.map(({ reason, count }) => (
                <li key={reason} className="flex min-h-12 items-center justify-between gap-4 px-4 py-3 sm:px-5">
                  <span className="text-[15px] text-foreground">{t(isDeclineReason(reason) ? `market.sellerOrders.reason.${reason}` : `market.sellerSales.reason.${reason}`)}</span>
                  <span className="text-[16px] font-semibold text-heading tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

const Title = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="mb-3.5 text-[19px] font-semibold text-heading sm:text-[21px]">
    {children}
  </h2>
);

/** One bar a day (or a week), from the reading side. The cursor, a finger or the arrow keys read a bar; the line above says the best one until then. */
function SalesChart({ sales: { bars }, period, day }: { sales: ShopSales; period: SalesPeriod; day: (value: string) => string }) {
  const { t, locale } = useSeller();
  const [at, setAt] = useState<number | null>(null);
  const weekly = period === "quarter";
  const title = t(weekly ? "market.sellerSales.byWeek" : "market.sellerSales.byDay");
  const top = chartTop(Math.max(...bars.map((bar) => bar.amount)));
  const best = bestBar(bars);
  const shown = bars[at ?? best ?? 0]!;
  const values = { day: day(shown.day), amount: formatMad(shown.amount, locale) };
  // Every day of a week, every fifth of a month, every third week: counted from today back.
  const every = { week: 1, month: 5, quarter: 3 }[period];
  return (
    <figure className="mt-7">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="text-[16px] font-semibold text-heading">{title}</span>
        <span aria-live="polite" className="text-[14px] text-foreground-muted tabular-nums">
          {at === null ? t(weekly ? "market.sellerSales.bestWeek" : "market.sellerSales.bestDay", values) : `${values.day}, ${values.amount}`}
        </span>
      </figcaption>
      <div
        role="group"
        tabIndex={0}
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const forward = (event.key === "ArrowRight") !== (locale === "ar");
          setAt((now) => (now === null ? bars.length - 1 : Math.max(0, Math.min(bars.length - 1, now + (forward ? 1 : -1)))));
        }}
        onBlur={() => setAt(null)}
        className="relative mt-3 h-[230px] rounded">
        {[1, 0.5, 0].map((part) => (
          <div key={part} className="absolute inset-x-0 border-t border-line" style={{ top: `calc(18px + (100% - 42px) * ${1 - part})` }}>
            {part === 1 && <span className="absolute -top-[18px] start-0 text-[12px] leading-[16px] text-foreground-muted tabular-nums">{formatMad(top, locale).replace(/,00/, "")}</span>}
          </div>
        ))}
        <div className="absolute inset-x-0 top-[18px] bottom-0 flex" onPointerLeave={() => setAt(null)}>
          {bars.map((bar, index) => {
            const back = bars.length - 1 - index;
            return (
              <div key={bar.day} onPointerEnter={() => setAt(index)} onPointerDown={() => setAt(index)} className="relative flex min-w-0 flex-1 flex-col items-center px-px">
                <div className="flex w-full flex-1 items-end justify-center">
                  <div className={`w-full max-w-7 rounded-t-[4px] bg-mark ${at === null || at === index ? "" : "opacity-40"}`} style={{ height: `${(bar.amount / top) * 100}%`, minHeight: bar.amount > 0 ? 3 : 0 }} />
                </div>
                <div className="h-6 shrink-0">
                  {(back % every === 0 || index === 0) && (
                    <span className={`${back === 0 ? "" : index === 0 ? (back % every === 0 ? "" : "sm:hidden") : "max-sm:hidden"} absolute bottom-0 text-[12px] leading-[16px] whitespace-nowrap text-foreground-muted ${back === 0 ? "end-0" : index === 0 ? "start-0" : "start-1/2 -translate-x-1/2 rtl:translate-x-1/2"}`}>{day(bar.day)}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* A table ignores the 1px size of `sr-only`: the wrapper is what hides it. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.day}>
                <th scope="row">{day(bar.day)}</th>
                <td>{formatMad(bar.amount, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
