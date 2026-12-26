"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { SearchIcon } from "@/components/icons";
import { DialogFrame } from "@/components/market/dialog";
import { CARD, FIELD, PRIMARY, SECONDARY, Skeleton, TEXT_LINK } from "@/components/market/parts";
import type { OfferDraft } from "@/lib/seller/api";
import { formatMad } from "@/neem/shared/marketplace/money";

import { CorrectionForm } from "./correction-form";
import { useLeave } from "./fields";
import { DraftWait, OfferFields, ProductLine, useOffer, useOfferDraft } from "./offer-form";
import { ListingStatePill, LoadFailed, PageHeader, Thumb } from "./parts";
import { promoLine } from "./promotions-data";
import { type Listing, useSeller, useShopData } from "./seller-context";

const FILTERS = ["all", "live", "sold_out", "paused", "in_review", "attention"] as const;
type Filter = (typeof FILTERS)[number];

const matches = (listing: Listing, filter: Filter) =>
  filter === "all" || (filter === "attention" ? listing.state === "rejected" || listing.state === "hidden" || listing.sync?.status === "failed" || listing.sync?.status === "exists" : listing.state === filter);

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const LINE = "xl:grid xl:grid-cols-[minmax(0,1fr)_160px_80px_150px_auto] xl:items-center xl:gap-4";

/**
 * What the shop sells (PLAN.md 7.6): found by name or by state, each opening its price and stock over
 * the list. The filter and the open product live in the address, so a link opens the same view.
 */
export function SellerProducts() {
  const { t, w, href } = useSeller();
  const { shop, products, loadProducts } = useShopData();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const asked = params.get("state");
  const filter: Filter = FILTERS.find((name) => name === asked) ?? "all";
  const editing = params.get("edit");
  const [query, setQuery] = useState("");

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const go = (next: { state?: Filter; edit?: string | null }) => {
    const search = new URLSearchParams();
    const state = next.state ?? filter;
    if (state !== "all") search.set("state", state);
    if (next.edit) search.set("edit", next.edit);
    router.replace(`${pathname}${search.size ? `?${search}` : ""}`, { scroll: false });
  };

  const listings = products.status === "ready" ? products.listings : null;
  const found = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return listings?.filter((item) => words.every((word) => plain(`${item.brand} ${item.name}`).includes(word))) ?? [];
  }, [listings, query]);
  const shown = found.filter((item) => matches(item, filter));
  const labels: Record<Filter, string> = { all: w.all, live: t("market.listing.state.live"), sold_out: t("market.listing.state.sold_out"), paused: t("market.listing.state.paused"), in_review: t("market.listing.state.in_review"), attention: w.attention };

  return (
    <div>
      <PageHeader title={t("market.listing.myProducts")} intro={w.productsIntro}>
        {listings?.length !== 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <Link href={href("/seller/products/promotions")} className={SECONDARY}>
              {t("market.promotions.title")}
            </Link>
            <Link href={href("/seller/products/import")} className={SECONDARY}>
              {w.bulk.entry}
            </Link>
            <Link href={href("/seller/products/add")} className={PRIMARY}>
              {t("market.listing.add")}
            </Link>
          </div>
        )}
      </PageHeader>
      {shop && shop.status !== "approved" && shop.status !== "suspended" && <p className="mt-5 rounded-xl bg-highlight px-4 py-3 text-[14.5px] text-heading">{t("market.listing.shopPendingNote")}</p>}
      {products.status === "error" ? (
        <div className="mt-6">
          <LoadFailed text={t("market.listing.loadFailed")} onRetry={loadProducts} />
        </div>
      ) : !listings ? (
        <div role="status" aria-label={w.loading} className="mt-6 space-y-4">
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-[320px] rounded-xl" />
        </div>
      ) : listings.length === 0 ? (
        <div className={`${CARD} mt-6 px-6 py-12 text-center`}>
          <h2 className="text-[20px] font-semibold text-heading">{t("market.listing.emptyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-[440px] text-[15px] leading-relaxed text-foreground-muted">{t("market.listing.emptyBody")}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link href={href("/seller/products/import")} className={SECONDARY}>
              {w.bulk.entry}
            </Link>
            <Link href={href("/seller/products/add")} className={PRIMARY}>
              {t("market.listing.add")}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-3 2xl:flex-row 2xl:items-center">
            <label className="relative block md:max-w-[420px] 2xl:w-[300px] 2xl:shrink-0">
              <span className="sr-only">{w.findProduct}</span>
              <SearchIcon size={18} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-foreground-muted" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={w.findProduct} autoComplete="off" className={`${FIELD} ps-11`} />
            </label>
            <div role="group" aria-label={w.status} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {FILTERS.map((name) => {
                const count = found.filter((item) => matches(item, name)).length;
                const on = name === filter;
                // Its place never moves; one that would leave nothing is off.
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    disabled={count === 0 && !on && name !== "all"}
                    onClick={() => go({ state: name })}
                    className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] font-medium whitespace-nowrap disabled:opacity-45 ${on ? "border-brand bg-brand text-on-brand" : "border-line bg-surface text-heading enabled:hover:border-mark enabled:hover:bg-highlight"}`}>
                    {labels[name]}
                    <span className={`tabular-nums ${on ? "text-on-brand/80" : "text-foreground-muted"}`}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {shown.length === 0 ? (
            <div className={`${CARD} mt-4 px-6 py-10 text-center`}>
              <p className="text-[15px] text-foreground-muted">{w.noneFound}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  go({ state: "all" });
                }}
                className={`${SECONDARY} mt-4`}>
                {w.clear}
              </button>
            </div>
          ) : (
            <div className={`${CARD} mt-4 overflow-hidden`}>
              <div aria-hidden="true" className={`hidden border-b border-line bg-surface-muted px-5 py-2.5 text-[13px] font-medium text-foreground-muted ${LINE}`}>
                <span>{w.product}</span>
                <span>{t("market.listing.price")}</span>
                <span>{t("market.listing.stock")}</span>
                <span>{w.status}</span>
                <span className="min-w-[60px]" />
              </div>
              <ul className="divide-y divide-line">
                {shown.map((listing) => (
                  <li key={listing.slug}>
                    <Row listing={listing} onOpen={(slug) => go({ edit: slug })} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {editing && <OfferDialog key={editing} slug={editing} onClose={() => go({ edit: null })} />}
    </div>
  );
}

function Row({ listing, onOpen }: { listing: Listing; onOpen: (slug: string) => void }) {
  const { t, w, locale } = useSeller();
  const { dropListing } = useShopData();
  const { sync } = listing;
  // A product Neem hasn't answered about yet has no page to open.
  const local = listing.slug.startsWith("new:");
  const price = listing.fromPrice === null ? "–" : listing.sizes > 1 ? t("market.listing.fromPrice", { price: formatMad(listing.fromPrice, locale) }) : formatMad(listing.fromPrice, locale);
  return (
    <div className={`relative px-4 py-3.5 sm:px-5 ${LINE} ${local ? "" : "hover:bg-surface-muted"}`}>
      <div className="flex min-w-0 items-center gap-3.5">
        <Thumb imagePath={listing.imagePath} icon={listing.icon} photo={listing.photo} size={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] text-foreground-muted">{listing.brand}</p>
          <p dir="auto" className="line-clamp-2 text-[15px] leading-snug font-semibold text-heading rtl:text-right">
            {local ? (
              listing.name
            ) : (
              // The whole row opens it.
              <button type="button" onClick={() => onOpen(listing.slug)} className="text-start after:absolute after:inset-0">
                <span className="sr-only">{w.edit}: </span>
                <bdi>{listing.name}</bdi>
              </button>
            )}
          </p>
          <p className="mt-1 text-[14px] text-foreground-muted tabular-nums xl:hidden">
            <span className="whitespace-nowrap">{price}</span> · <span className="whitespace-nowrap">{t("market.listing.inStock", { count: listing.available })}</span>
          </p>
          {listing.promotion && <p className="mt-0.5 text-[13.5px] font-medium text-mark">{promoLine(listing.promotion, t, locale)}</p>}
        </div>
      </div>
      <p className="hidden text-[14.5px] font-medium text-heading tabular-nums xl:block">{price}</p>
      <p className={`hidden text-[14.5px] tabular-nums xl:block ${listing.available === 0 ? "font-semibold text-danger" : "text-foreground"}`}>{listing.available}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 max-xl:mt-2 max-xl:ps-[70px]">
        {sync?.status === "sending" ? (
          <span className="text-[13.5px] font-medium text-foreground-muted">{t("market.listing.saving")}…</span>
        ) : sync?.status === "failed" ? (
          <>
            <span className="text-[13.5px] font-medium text-danger">{t("market.listing.saveFailed")}</span>
            <button type="button" onClick={sync.retry} className={`relative text-[13.5px] ${TEXT_LINK}`}>
              {t("market.myShop.tryAgain")}
            </button>
          </>
        ) : sync?.status === "exists" ? (
          <button
            type="button"
            onClick={() => {
              dropListing(listing.slug);
              onOpen(sync.slug);
            }}
            className={`relative text-start text-[13.5px] ${TEXT_LINK}`}>
            {t("market.listing.alreadyInCatalog")}
          </button>
        ) : (
          <ListingStatePill state={listing.state} />
        )}
      </div>
      <span aria-hidden="true" className="hidden min-w-[60px] text-end text-[14px] font-semibold text-mark xl:block">
        {!local && w.edit}
      </span>
      {listing.reviewNote && (listing.state === "rejected" || listing.state === "hidden") && (
        <p className="mt-1.5 ps-[70px] text-[13.5px] leading-snug text-danger xl:col-span-5 xl:mt-0">
          <bdi>{listing.reviewNote}</bdi>
        </p>
      )}
    </div>
  );
}

/** Price, stock and visibility of one product, over the list; also where a mistake on its page is reported. */
function OfferDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { t, w } = useSeller();
  const { state, retry } = useOfferDraft(slug);
  const [correcting, setCorrecting] = useState(false);
  const [sent, setSent] = useState(false);
  if (state.status !== "ready")
    return (
      <DialogFrame open wide onClose={onClose} title={t("market.listing.editTitle")} closeLabel={w.close}>
        <DraftWait state={state} retry={retry} />
      </DialogFrame>
    );
  if (correcting)
    return (
      <CorrectionForm
        slug={slug}
        onClose={() => setCorrecting(false)}
        onSent={() => {
          setSent(true);
          setCorrecting(false);
        }}
      />
    );
  return <OfferEditor draft={state.draft} sent={sent || state.draft.correctionOpen} onCorrect={() => setCorrecting(true)} onClose={onClose} />;
}

function OfferEditor({ draft, sent, onCorrect, onClose }: { draft: OfferDraft; sent: boolean; onCorrect: () => void; onClose: () => void }) {
  const { t, w, locale } = useSeller();
  const { saveOffer } = useShopData();
  const form = useOffer(draft);
  const [tried, setTried] = useState(false);
  const { tryLeave, question } = useLeave(form.dirty, onClose);
  return (
    <>
      <DialogFrame
        open
        wide
        onClose={tryLeave}
        title={t(draft.offer ? "market.listing.editTitle" : "market.listing.priceTitle")}
        closeLabel={w.close}
        footer={
          <div className="flex items-center justify-end gap-3">
            {tried && !form.clean && <p role="alert" className="me-auto text-[13.5px] font-medium text-danger">{t("market.myShop.fixFields")}</p>}
            <button type="submit" form="offer" className={PRIMARY}>
              {t(draft.offer ? "market.myShop.save" : "market.listing.putOnSale")}
            </button>
          </div>
        }>
        <form
          id="offer"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setTried(true);
            if (!form.clean) return;
            saveOffer(draft, form.clean);
            onClose();
          }}
          className="space-y-5">
          <ProductLine product={draft.product} />
          {draft.offer?.promotion && <p className="rounded-xl bg-highlight px-4 py-3 text-[14px] leading-relaxed text-heading">{t("market.promotions.inOffer", { promo: promoLine(draft.offer.promotion, t, locale) })}</p>}
          <OfferFields form={form} show={tried} />
          {draft.product.status === "published" && (
            <div className="px-1">
              <p className="text-[14.5px] font-medium text-heading">{t(sent ? "market.correction.sentTitle" : "market.correction.entryTitle")}</p>
              <p className="mt-0.5 text-[13.5px] text-foreground-muted">{t(sent ? "market.correction.sentBody" : "market.correction.entryBody")}</p>
              {/* What was typed on the offer would be lost: save it first. */}
              <button type="button" disabled={form.dirty} onClick={onCorrect} className={`mt-1.5 text-[14px] disabled:no-underline disabled:opacity-45 ${TEXT_LINK}`}>
                {t(sent ? "market.correction.change" : "market.correction.whatTitle")}
              </button>
            </div>
          )}
        </form>
      </DialogFrame>
      {question}
    </>
  );
}
