"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ArrowRightIcon, SearchIcon } from "@/components/icons";
import { CARD, FIELD, PRIMARY, Skeleton, TEXT_LINK } from "@/components/market/parts";
import { wholeDay } from "@/lib/whole-day";
import { formatMad } from "@/neem/shared/marketplace/money";
import { canPromote, daysProblem, isDay, MAX_PROMO_AHEAD_DAYS, MAX_PROMO_DAYS, MAX_PROMO_PRODUCTS, moroccoDay, percentOk, PROMO_LENGTHS, PROMO_PERCENTS, promoPrice, type PromotionDays, promotionLength } from "@/neem/shared/marketplace/promotions";
import { addDays } from "@/neem/shared/marketplace/sales";

import { DANGER, Field, Question, StepFrame, useLeave } from "./fields";
import { LoadFailed, PageHeader, Thumb } from "./parts";
import { promoLine, type ShownPromotion } from "./promotions-data";
import { type Listing, useSeller, useShopData } from "./seller-context";

const STATES = ["running", "coming", "ended"] as const;
const choice = (on: boolean) => `h-11 rounded-full border px-4 text-[14.5px] font-medium whitespace-nowrap tabular-nums ${on ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-heading hover:border-mark hover:bg-highlight"}`;

function Days({ from, to }: PromotionDays) {
  const { t, locale } = useSeller();
  return from === to ? t("market.promotions.oneDay", { from: wholeDay(from, locale) }) : t("market.promotions.days", { from: wholeDay(from, locale), to: wholeDay(to, locale) });
}

/** The shop's promotions (PLAN.md 7.6), as in the app: running, planned and the latest ended. */
export function SellerPromotions() {
  const { t, w, href } = useSeller();
  const { promotions } = useShopData();
  const { list, failed, load, stop } = promotions;
  const [asking, setAsking] = useState<ShownPromotion | null>(null);
  useEffect(() => load(), [load]);
  const coming = asking?.state === "coming";
  const add = (
    <Link href={href("/seller/products/promotions/new")} className={PRIMARY}>
      {t("market.promotions.add")}
    </Link>
  );
  return (
    <div>
      <Link href={href("/seller/products")} className={`mb-2 inline-flex min-h-11 items-center gap-1.5 text-[14px] ${TEXT_LINK}`}>
        <ArrowRightIcon size={14} className="-scale-x-100 rtl:scale-x-100" /> {t("market.listing.myProducts")}
      </Link>
      <PageHeader title={t("market.promotions.title")} intro={t("market.promotions.hint")}>
        {list && list.length > 0 && add}
      </PageHeader>
      <div className="mt-6">
        {list ? (
          list.length === 0 ? (
            <div className={`${CARD} px-6 py-12 text-center`}>
              <h2 className="text-[20px] font-semibold text-heading">{t("market.promotions.emptyTitle")}</h2>
              <p className="mx-auto mt-2 mb-5 max-w-[440px] text-[15px] leading-relaxed text-foreground-muted">{t("market.promotions.emptyBody")}</p>
              {add}
            </div>
          ) : (
            <div className="space-y-8">
              {STATES.map((group) => {
                const items = list.filter((item) => item.state === group);
                return (
                  items.length > 0 && (
                    <section key={group}>
                      <h2 className="mb-3 text-[18px] font-semibold text-heading">{t(`market.promotions.${group}`)}</h2>
                      <ul className="grid items-start gap-4 lg:grid-cols-2">
                        {items.map((item) => (
                          <li key={item.id}>
                            <PromotionCard promotion={item} onStop={() => setAsking(item)} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  )
                );
              })}
            </div>
          )
        ) : failed ? (
          <LoadFailed text={t("market.promotions.loadFailed")} onRetry={load} />
        ) : (
          <div role="status" aria-label={w.loading} className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-52 rounded-xl" />
            <Skeleton className="h-52 rounded-xl" />
          </div>
        )}
      </div>
      <Question
        open={asking !== null}
        title={t(coming ? "market.promotions.cancelTitle" : "market.promotions.stopTitle")}
        body={t(coming ? "market.promotions.cancelBody" : "market.promotions.stopBody")}
        confirm={t(coming ? "market.promotions.cancel" : "market.promotions.stop")}
        keep={t("market.promotions.keep")}
        onConfirm={() => {
          if (asking) stop(asking);
          setAsking(null);
        }}
        onClose={() => setAsking(null)}
      />
    </div>
  );
}

const FEW = 4;

function PromotionCard({ promotion, onStop }: { promotion: ShownPromotion; onStop: () => void }) {
  const { t } = useSeller();
  const [open, setOpen] = useState(false);
  const { percent, products, state, sync } = promotion;
  return (
    <article className={`${CARD} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className={`text-[20px] leading-tight font-semibold ${state === "ended" ? "text-foreground-muted" : "text-heading"}`}>{t("market.promotions.off", { percent })}</h3>
          <p className="mt-1 text-[15px] text-foreground">
            <Days {...promotion} />
          </p>
          {promotion.stopped && <p className="mt-0.5 text-[13.5px] text-foreground-muted">{t("market.promotions.cancelled")}</p>}
        </div>
        {state !== "ended" && !sync && (
          <button type="button" onClick={onStop} className={DANGER}>
            {t(state === "coming" ? "market.promotions.cancel" : "market.promotions.stop")}
          </button>
        )}
      </div>
      <ul className="mt-4 space-y-2.5">
        {(open ? products : products.slice(0, FEW)).map((product) => (
          <li key={product.slug} className="flex items-center gap-3">
            <Thumb imagePath={product.imagePath} icon={product.icon} size={40} />
            <span className="min-w-0 text-[14.5px] leading-snug text-foreground">
              <bdi>
                {product.brand} {product.name}
              </bdi>
            </span>
          </li>
        ))}
      </ul>
      {products.length > FEW && (
        <button type="button" onClick={() => setOpen(!open)} className={`mt-3 text-[14px] ${TEXT_LINK}`}>
          {open ? t("market.promotions.showLess") : `${t("market.promotions.showAll")} (${products.length})`}
        </button>
      )}
      {sync?.status === "sending" && <p className="mt-3 text-[13.5px] font-medium text-foreground-muted">{t("market.promotions.sending")}…</p>}
      {sync?.status === "failed" && (
        <p className="mt-3 flex flex-wrap gap-x-3 text-[14px]">
          <span className="font-medium text-danger">{t("market.promotions.notSaved")}</span>
          <button type="button" onClick={sync.retry} className={TEXT_LINK}>
            {t("market.myShop.tryAgain")}
          </button>
        </p>
      )}
    </article>
  );
}

/** A new one, in three steps: which products, how much off, for how long. */
export function NewPromotion() {
  const { t, w, href } = useSeller();
  const router = useRouter();
  const { products, loadProducts, promotions } = useShopData();
  useEffect(() => loadProducts(), [loadProducts]);
  const [today] = useState(() => moroccoDay(new Date()));
  const [step, setStep] = useState(1);
  const [tried, setTried] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [percent, setPercent] = useState("20");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 6));
  const close = () => router.push(href("/seller/products/promotions"));
  const { tryLeave, question } = useLeave(picked.size > 0, close);

  // Not the ones Neem still checks; one already in a promotion shows, and says until when.
  const listings = useMemo(() => (products.status === "ready" ? products.listings.filter((item) => item.promotion || canPromote(item)) : null), [products]);
  const chosen = listings?.filter((item) => canPromote(item) && picked.has(item.slug)) ?? [];
  const off = Number(percent);
  const problem = step === 1 ? (chosen.length === 0 ? "products" : chosen.length > MAX_PROMO_PRODUCTS ? "too_many" : null) : step === 2 ? (percentOk(off) ? null : "percent") : daysProblem({ from, to }, today);
  const go = (next: number) => {
    setTried(false);
    setStep(next);
    window.scrollTo(0, 0);
  };
  const next = () => {
    setTried(true);
    if (problem) return;
    if (step < 3) return go(step + 1);
    promotions.send({ percent: off, from, to, products: chosen.map(({ slug, name, brand, imagePath, icon }) => ({ slug, name, brand, imagePath, icon })) }, today);
    close();
  };
  const heads = [
    ["productsTitle", "productsSubtitle"],
    ["percentTitle", "percentSubtitle"],
    ["daysTitle", "daysSubtitle"],
  ] as const;
  const [title, subtitle] = heads[step - 1]!;
  return (
    <>
      <StepFrame
        step={step}
        total={3}
        title={t(`market.promotions.${title}`)}
        subtitle={t(`market.promotions.${subtitle}`)}
        onBack={step > 1 ? () => go(step - 1) : undefined}
        onClose={tryLeave}
        onNext={next}
        next={step < 3 ? w.next : t(from === today ? "market.promotions.start" : "market.promotions.plan")}
        error={tried && problem !== null && t(`market.promotions.errors.${problem}`)}
        note={step === 1 && chosen.length > 0 && t("market.promotions.chosen", { count: chosen.length })}>
        {step === 1 ? (
          products.status === "error" ? (
            <LoadFailed text={t("market.listing.loadFailed")} onRetry={loadProducts} />
          ) : listings === null ? (
            <Skeleton className="h-[360px] rounded-xl" />
          ) : (
            <Products listings={listings} picked={picked} setPicked={setPicked} />
          )
        ) : step === 2 ? (
          <Percent value={percent} set={setPercent} invalid={tried && problem !== null} chosen={chosen} />
        ) : (
          <Period from={from} to={to} today={today} set={(days) => (setFrom(days.from), setTo(days.to))} summary={`${t("market.promotions.off", { percent: off })} · ${t("market.promotions.count", { count: chosen.length })}`} />
        )}
      </StepFrame>
      {question}
    </>
  );
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Products({ listings, picked, setPicked }: { listings: Listing[]; picked: ReadonlySet<string>; setPicked: (next: ReadonlySet<string>) => void }) {
  const { t, locale } = useSeller();
  const [query, setQuery] = useState("");
  if (listings.length === 0) return <p className="text-[15px] leading-relaxed text-foreground-muted">{t("market.promotions.noProducts")}</p>;
  const words = plain(query).split(/\s+/).filter(Boolean);
  const shown = listings.filter((item) => words.every((word) => plain(`${item.brand} ${item.name}`).includes(word)));
  const free = listings.filter(canPromote);
  const all = free.length > 0 && free.every((item) => picked.has(item.slug));
  const toggle = (slug: string) => {
    const next = new Set(picked);
    if (!next.delete(slug)) next.add(slug);
    setPicked(next);
  };
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        {listings.length > 6 && (
          <label className="relative block min-w-[220px] flex-1">
            <span className="sr-only">{t("market.promotions.find")}</span>
            <SearchIcon size={18} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-foreground-muted" />
            {/* Enter searches here; it doesn't go to the next step. */}
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} placeholder={t("market.promotions.find")} autoComplete="off" className={`${FIELD} ps-11`} />
          </label>
        )}
        {free.length > 1 && words.length === 0 && (
          <button type="button" onClick={() => setPicked(all ? new Set() : new Set(free.map((item) => item.slug)))} className={`ms-auto min-h-11 text-[14.5px] ${TEXT_LINK}`}>
            {t(all ? "market.promotions.none" : "market.promotions.all")}
          </button>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="py-4 text-[15px] text-foreground-muted">{t("market.promotions.noMatch")}</p>
      ) : (
        <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
          {shown.map((item) => {
            const can = canPromote(item);
            return (
              <li key={item.slug}>
                <label className={`flex items-center gap-3 px-4 py-3 sm:gap-4 ${can ? "cursor-pointer hover:bg-surface-muted" : ""}`}>
                  <input type="checkbox" disabled={!can} checked={can && picked.has(item.slug)} onChange={() => toggle(item.slug)} className={`size-5 shrink-0 accent-[var(--color-brand)] ${can ? "" : "invisible"}`} />
                  <Thumb imagePath={item.imagePath} icon={item.icon} photo={item.photo} size={52} />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-[13px] text-foreground-muted rtl:text-right">{item.brand}</span>
                    <span dir="auto" className="block text-[15px] leading-snug font-semibold text-heading rtl:text-right">
                      {item.name}
                    </span>
                    {item.fromPrice !== null && <span className="mt-0.5 block text-[14px] text-foreground tabular-nums sm:hidden">{formatMad(item.fromPrice, locale)}</span>}
                    {item.promotion && <span className="mt-0.5 block text-[13.5px] text-foreground-muted">{promoLine(item.promotion, t, locale)}</span>}
                  </span>
                  {item.fromPrice !== null && <span className="shrink-0 text-[14.5px] font-medium text-heading tabular-nums max-sm:hidden">{formatMad(item.fromPrice, locale)}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

const SAMPLE = 5;

function Percent({ value, set, invalid, chosen }: { value: string; set: (value: string) => void; invalid: boolean; chosen: Listing[] }) {
  const { t, locale } = useSeller();
  const off = Number(value);
  const priced = chosen.filter((item) => item.fromPrice !== null);
  return (
    <>
      <div role="group" aria-label={t("market.promotions.percentTitle")} className="flex flex-wrap gap-2.5">
        {PROMO_PERCENTS.map((percent) => (
          <button key={percent} type="button" aria-pressed={percent === off} onClick={() => set(String(percent))} className={choice(percent === off)}>
            {percent}%
          </button>
        ))}
      </div>
      <Field label={t("market.promotions.percentOther")} className="mt-5 w-[160px]">
        {(ids) => (
          <span className="relative block">
            <input {...ids} {...(invalid ? { "aria-invalid": true } : {})} value={value} onChange={(event) => set(event.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={2} autoComplete="off" className={`${FIELD} pe-10 tabular-nums`} />
            <span className="pointer-events-none absolute end-4 top-0 flex h-12 items-center text-foreground-muted">%</span>
          </span>
        )}
      </Field>
      {percentOk(off) && priced.length > 0 && (
        <>
          <h2 className="mt-7 mb-3 text-[16px] font-semibold text-heading">{t("market.promotions.priceNow")}</h2>
          <ul className={`${CARD} divide-y divide-line`}>
            {priced.slice(0, SAMPLE).map((item) => (
              <li key={item.slug} className="flex items-center justify-between gap-4 px-4 py-3">
                <span dir="auto" className="min-w-0 text-[14.5px] leading-snug text-foreground rtl:text-right">
                  {item.name}
                </span>
                <span className="shrink-0 text-end tabular-nums">
                  <span className="block text-[16px] font-semibold text-heading">{formatMad(promoPrice(item.fromPrice!, off), locale)}</span>
                  <s className="text-[13px] text-foreground-muted">{formatMad(item.fromPrice!, locale)}</s>
                </span>
              </li>
            ))}
            {priced.length > SAMPLE && <li className="px-4 py-3 text-[13.5px] text-foreground-muted">{t("market.promotions.more", { count: priced.length - SAMPLE })}</li>}
          </ul>
          <p className="mt-3 text-[13.5px] leading-relaxed text-foreground-muted">{t("market.promotions.honest")}</p>
        </>
      )}
    </>
  );
}

function Period({ from, to, today, set, summary }: PromotionDays & { today: string; set: (days: PromotionDays) => void; summary: string }) {
  const { t } = useSeller();
  const length = isDay(from) && isDay(to) ? promotionLength({ from, to }) : 0;
  // Moving the first day keeps how long it lasts.
  const start = (day: string) => set({ from: day, to: isDay(day) && length > 0 ? addDays(day, length - 1) : to });
  return (
    <>
      <div role="group" aria-label={t("market.promotions.lasts")} className="flex flex-wrap gap-2.5">
        {PROMO_LENGTHS.map((days) => (
          <button key={days} type="button" aria-pressed={days === length} disabled={!isDay(from)} onClick={() => set({ from, to: addDays(from, days - 1) })} className={choice(days === length)}>
            {t("market.promotions.dayCount", { count: days })}
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label={t("market.promotions.firstDay")}>{(ids) => <input {...ids} type="date" required value={from} min={today} max={addDays(today, MAX_PROMO_AHEAD_DAYS)} onChange={(event) => start(event.target.value)} className={FIELD} />}</Field>
        <Field label={t("market.promotions.lastDay")}>
          {(ids) => <input {...ids} type="date" required value={to} min={from} max={isDay(from) ? addDays(from, MAX_PROMO_DAYS - 1) : undefined} onChange={(event) => set({ from, to: event.target.value })} className={FIELD} />}
        </Field>
      </div>
      {length > 0 && (
        <div className={`${CARD} mt-7 p-5`}>
          <h2 className="text-[14px] font-medium text-foreground-muted">{t("market.promotions.summary")}</h2>
          <p className="mt-1 text-[18px] font-semibold text-heading">{summary}</p>
          <p className="mt-0.5 text-[15px] text-foreground">
            <Days from={from} to={to} />
          </p>
        </div>
      )}
    </>
  );
}
