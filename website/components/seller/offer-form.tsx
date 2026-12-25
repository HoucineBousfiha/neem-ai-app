"use client";

import { useCallback, useEffect, useState } from "react";

import { CARD, FIELD, Skeleton } from "@/components/market/parts";
import { ApiError, type OfferDraft } from "@/lib/seller/api";
import { checkOfferForm, madText, MAX_STOCK, OFFER_NOTE_MAX, parseMadText, parseStockText } from "@/neem/shared/marketplace/listing";
import { pickLocalized } from "@/neem/shared/marketplace/localized";

import { Amount, AREA, Field, FieldError, Switch } from "./fields";
import { LoadFailed, Thumb } from "./parts";
import { useSeller, useShopData } from "./seller-context";

export type PriceLine = { price: string; compareAtPrice: string; stock: string };

/** A size's price line as the shared checks want it. */
export const readLine = (line: PriceLine) => ({ price: parseMadText(line.price) ?? Number.NaN, compareAtPrice: parseMadText(line.compareAtPrice), stock: parseStockText(line.stock) });

const PROBLEM: Record<string, string> = { price: "priceError", compare: "compareError", stock: "stockError", label: "sizeLabelError", duplicate: "sizeDuplicateError" };

/** Price, former price and stock of one size, side by side. */
export function PriceFields({ line, onChange, problem }: { line: PriceLine; onChange: (change: Partial<PriceLine>) => void; problem?: string | false }) {
  const { t } = useSeller();
  const invalid = (name: string) => (problem === name ? { "aria-invalid": true as const } : {});
  return (
    <div>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
        <Field label={t("market.listing.price")}>{(ids) => <Amount ids={{ ...ids, ...invalid("price") }} value={line.price} onChange={(price) => onChange({ price })} placeholder="149" unit={t("market.listing.currency")} />}</Field>
        <Field label={t("market.listing.compareAt")}>{(ids) => <Amount ids={{ ...ids, ...invalid("compare") }} value={line.compareAtPrice} onChange={(compareAtPrice) => onChange({ compareAtPrice })} unit={t("market.listing.currency")} />}</Field>
        <Field label={t("market.listing.stock")} className="max-sm:col-span-2">
          {(ids) => <input {...ids} {...invalid("stock")} value={line.stock} onChange={(event) => onChange({ stock: event.target.value })} placeholder="0" inputMode="numeric" autoComplete="off" maxLength={String(MAX_STOCK).length + 1} className={`${FIELD} tabular-nums`} />}
        </Field>
      </div>
      {problem && (
        <div className="mt-2">
          <FieldError>{t(`market.listing.${PROBLEM[problem] ?? "fixThis"}`)}</FieldError>
        </div>
      )}
    </div>
  );
}

type DraftState = { status: "loading" } | { status: "ready"; draft: OfferDraft } | { status: "error"; notFound: boolean };

/** The product and what the shop sells of it, read when the form opens. */
export function useOfferDraft(slug: string) {
  const { api } = useShopData();
  const [state, setState] = useState<DraftState>({ status: "loading" });
  const load = useCallback(
    () =>
      api<OfferDraft>(`my-shop/products/${encodeURIComponent(slug)}`)
        .then((draft) => setState({ status: "ready", draft }))
        .catch((err: unknown) => setState({ status: "error", notFound: err instanceof ApiError && err.status === 404 })),
    [api, slug],
  );
  useEffect(() => {
    load();
  }, [load]);
  return {
    state,
    retry: () => {
      setState({ status: "loading" });
      load();
    },
  };
}

export function DraftWait({ state, retry }: { state: Exclude<DraftState, { status: "ready" }>; retry: () => void }) {
  const { t, w } = useSeller();
  if (state.status === "error") return state.notFound ? <p className="text-[15px] text-foreground-muted">{t("market.listing.notFound")}</p> : <LoadFailed text={t("market.listing.loadFailed")} onRetry={retry} />;
  return (
    <div role="status" aria-label={w.loading} className="space-y-4">
      <Skeleton className="h-16" />
      <Skeleton className="h-36 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}

/** The offer as typed: each size's price and stock, on sale or paused, the shop's note. */
export function useOffer(draft: OfferDraft) {
  const { locale } = useSeller();
  const [start] = useState(() => ({
    live: draft.offer?.status !== "paused",
    note: draft.offer ? pickLocalized(draft.offer.note, locale) : "",
    lines: draft.product.variants.map((variant) => {
      const line = draft.offer?.variants.find((item) => item.variantId === variant.id);
      return {
        variantId: variant.id,
        label: variant.label,
        // A new offer starts with every size, an existing one with those it sells.
        sold: draft.offer ? !!line?.active : true,
        price: madText(line?.price ?? null),
        compareAtPrice: madText(line?.compareAtPrice ?? null),
        stock: line ? String(line.stock) : "",
        reserved: line?.reserved ?? 0,
      };
    }),
  }));
  const [values, setValues] = useState(start);
  const { problems, clean } = checkOfferForm(
    { status: values.live ? "live" : "paused", note: values.note, variants: values.lines.map((line) => ({ variantId: line.variantId, sold: line.sold, ...readLine(line) })) },
    new Set(values.lines.map((line) => line.variantId)),
  );
  return { values, set: (change: Partial<typeof start>) => setValues((now) => ({ ...now, ...change })), problems, clean, dirty: JSON.stringify(values) !== JSON.stringify(start) };
}

export function ProductLine({ product, children }: { product: OfferDraft["product"]; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <Thumb imagePath={product.imagePath} icon={product.icon} size={64} />
      <div className="min-w-0 flex-1">
        <p dir="auto" className="text-[16px] leading-snug font-semibold text-heading rtl:text-right">
          {product.name}
        </p>
        <p className="mt-0.5 text-[14px] text-foreground-muted">{product.brand}</p>
      </div>
      {children}
    </div>
  );
}

export function OfferFields({ form: { values, set, problems }, show }: { form: ReturnType<typeof useOffer>; show: boolean }) {
  const { t } = useSeller();
  const change = (variantId: string, next: Partial<(typeof values.lines)[number]>) => set({ lines: values.lines.map((line) => (line.variantId === variantId ? { ...line, ...next } : line)) });
  return (
    <div className="space-y-4">
      {values.lines.map((line) => (
        <fieldset key={line.variantId} className={`${CARD} p-4 sm:p-5`}>
          <legend className="sr-only">{line.label}</legend>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p aria-hidden="true" className="text-[16px] font-semibold text-heading">
                <bdi>{line.label}</bdi>
              </p>
              {line.reserved > 0 && <p className="text-[13px] text-foreground-muted">{t("market.listing.reserved", { count: line.reserved })}</p>}
              {!line.sold && <p className="text-[13.5px] text-foreground-muted">{t("market.listing.notSold")}</p>}
            </div>
            {values.lines.length > 1 && <Switch checked={line.sold} onChange={(sold) => change(line.variantId, { sold })} label={t("market.listing.sellSize", { size: line.label })} hideLabel />}
          </div>
          {line.sold && (
            <div className="mt-3">
              <PriceFields line={line} onChange={(next) => change(line.variantId, next)} problem={show && problems[`variant:${line.variantId}`]} />
            </div>
          )}
        </fieldset>
      ))}
      {show && problems.none && <FieldError>{t("market.listing.noSizeError")}</FieldError>}
      <div className={`${CARD} space-y-5 p-4 sm:p-5`}>
        <Switch checked={values.live} onChange={(live) => set({ live })} label={t("market.listing.onSale")} hint={t(values.live ? "market.listing.onSaleHint" : "market.listing.pausedHint")} />
        <Field label={t("market.listing.note")} error={show && problems.note && t("market.listing.noteError")}>
          {(ids) => <textarea {...ids} dir="auto" rows={2} value={values.note} onChange={(event) => set({ note: event.target.value })} placeholder={t("market.listing.notePlaceholder")} maxLength={OFFER_NOTE_MAX + 20} className={`${AREA} min-h-[76px] rtl:text-right`} />}
        </Field>
      </div>
    </div>
  );
}
