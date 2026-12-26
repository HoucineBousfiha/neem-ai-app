"use client";

import { ArrowRightIcon, CheckIcon, InfoIcon, ScanIcon } from "@/components/icons";
import { CARD, Skeleton } from "@/components/market/parts";
import type { CatalogMatches } from "@/lib/seller/api";
import type { Photo } from "@/lib/seller/photos";
import type { PhotoReading } from "@/lib/seller/product-draft";
import type { CleanNewProductForm } from "@/neem/shared/marketplace/listing";
import { formatMad } from "@/neem/shared/marketplace/money";

import { Pill, Thumb } from "./parts";
import { useSeller } from "./seller-context";

// The AI Product Studio's pieces (PLAN.md 7.6), as in the app: the wait, the catalog products it may
// be, what is left to confirm, and the page as buyers will see it.

/** Catalog products to pick from. */
export function CatalogMatchList({ products, onPick }: { products: CatalogMatches["products"]; onPick: (slug: string) => void }) {
  const { t } = useSeller();
  return (
    <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
      {products.map((product) => (
        <li key={product.slug}>
          <button type="button" onClick={() => onPick(product.slug)} className="group flex w-full items-center gap-4 px-4 py-3 text-start hover:bg-surface-muted">
            <Thumb imagePath={product.imagePath} icon={product.icon} size={56} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] text-foreground-muted">{product.brand}</span>
              <span className="block text-[15px] leading-snug font-semibold text-heading">
                <bdi>{product.name}</bdi>
              </span>
              <span className="block truncate text-[13px] text-foreground-muted">
                <bdi>{product.sizes.join(" · ")}</bdi>
              </span>
              {product.listed && <span className="mt-0.5 block text-[13px] font-medium text-mark">{t("market.listing.alreadyListed")}</span>}
            </span>
            {product.inReview && <Pill>{t("market.listing.state.in_review")}</Pill>}
            <ArrowRightIcon size={16} className="shrink-0 text-foreground-muted group-hover:text-mark rtl:-scale-x-100" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The wait, where its result will show. */
export function ReadingPhotos({ photos }: { photos: Photo[] }) {
  const { t } = useSeller();
  return (
    <div role="status" className="space-y-5">
      <div className={`${CARD} p-5 sm:p-6`}>
        <div className="flex gap-2" aria-hidden="true">
          {photos.map((photo) => (
            <Thumb key={photo.id} imagePath={null} photo={photo.url} size={56} />
          ))}
        </div>
        <p className="mt-4 text-[17px] font-semibold text-heading">{t("market.newProduct.draft.reading")}</p>
        <p className="mt-1 text-[14.5px] leading-relaxed text-foreground-muted">{t("market.newProduct.draft.readingBody")}</p>
      </div>
      <div aria-hidden="true" className="space-y-4">
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-12 rounded-xl" />
      </div>
    </div>
  );
}

/** One line above the fields on how the reading went; nothing when the seller fills it in alone. */
export function ReadingNote({ reading }: { reading: PhotoReading }) {
  const { t } = useSeller();
  if (reading.status !== "done" && reading.status !== "failed") return null;
  const draft = reading.status === "done" ? reading.answer.draft : null;
  const good = draft?.status === "read";
  const key = reading.status === "failed" ? reading.reason : good ? (draft.values.brandName && draft.values.name && draft.values.categoryId ? "filled" : "partial") : draft?.status === "not_skincare" ? "notSkincare" : "unreadable";
  const Icon = good ? ScanIcon : InfoIcon;
  return (
    <p role="status" className="mb-5 flex gap-3 text-[14.5px] leading-relaxed text-foreground">
      <Icon size={20} className={`mt-0.5 shrink-0 ${good ? "text-mark" : "text-[var(--neem-alert-warning)]"}`} />
      {t(`market.newProduct.draft.${key}`)}
    </p>
  );
}

/** Under a field Neem isn't sure of: the seller confirms it, or corrects it above. */
export function ToConfirm({ field, missed, onConfirm }: { field: string; missed: boolean; onConfirm: () => void }) {
  const { t } = useSeller();
  return (
    <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border py-2 ps-4 pe-2 ${missed ? "border-danger" : "border-[var(--neem-alert-warning)]"}`}>
      <span className="min-w-0 flex-1 text-[14px] text-foreground">{t("market.newProduct.draft.check")}</span>
      <button
        type="button"
        onClick={onConfirm}
        aria-label={`${field}: ${t("market.newProduct.draft.confirm")}`}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface-muted px-4 text-[14px] font-semibold text-heading hover:border-mark hover:bg-highlight">
        <CheckIcon size={15} />
        {t("market.newProduct.draft.confirm")}
      </button>
    </div>
  );
}

/** The page as buyers will see it, in the product page's order; choosing a photo makes it the main one. */
export function ProductPreview({ product, category, photos, onMain }: { product: CleanNewProductForm; category: string; photos: Photo[]; onMain: (id: string) => void }) {
  const { t, locale } = useSeller();
  const main = photos[0];
  const sections = [
    { key: "about", body: product.description },
    { key: "benefits", body: product.benefits.map((benefit) => `• ${benefit}`).join("\n") },
    { key: "ingredients", body: product.ingredients.join(", ") },
    { key: "concerns", body: product.concerns.map((concern) => t(`skinConcerns.${concern}`)).join(" · ") },
    { key: "usage", body: product.usage },
  ].filter((section) => section.body);
  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="grid gap-5 p-4 sm:grid-cols-[240px_1fr] sm:p-5">
        <div className="min-w-0">
          {main && (
            // A photo of this browser, not on ImageKit yet.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={main.url} alt="" className="aspect-square w-full rounded-xl bg-[var(--neem-stage)] object-contain" />
          )}
          {photos.length > 1 && (
            <>
              <div role="group" aria-label={t("market.newProduct.photosTitle")} className="mt-3 flex flex-wrap gap-2">
                {photos.map((photo, i) => (
                  <button key={photo.id} type="button" aria-pressed={i === 0} aria-label={`${t("market.newProduct.mainPhoto")} ${i + 1}`} onClick={() => onMain(photo.id)} className={`rounded-lg border-2 ${i === 0 ? "border-brand" : "border-transparent hover:border-line"}`}>
                    <Thumb imagePath={null} photo={photo.url} size={48} />
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[13px] text-foreground-muted">{t("market.newProduct.makeMain")}</p>
            </>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[14px] text-foreground-muted">
            <bdi>{product.brandName}</bdi>
            {!product.brandId && ` · ${t("market.newProduct.newBrand")}`}
          </p>
          <p dir="auto" className="mt-0.5 text-[20px] leading-snug font-semibold text-heading rtl:text-right">
            {product.name}
          </p>
          <p className="mt-1 text-[14px] text-foreground-muted">{category}</p>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {product.variants.map((size) => (
              <li key={size.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-[14.5px]">
                <bdi className="font-medium text-heading">{size.label}</bdi>
                <span className="flex items-baseline gap-4 tabular-nums">
                  <span className="text-foreground-muted">{t("market.listing.inStock", { count: size.stock })}</span>
                  {size.compareAtPrice !== null && <s className="text-foreground-muted">{formatMad(size.compareAtPrice, locale)}</s>}
                  <span className="font-semibold text-heading">{formatMad(size.price, locale)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {sections.length > 0 && (
        <div className="space-y-4 border-t border-line p-4 sm:p-5">
          {sections.map((section) => (
            <div key={section.key}>
              <h2 className="text-[15px] font-semibold text-heading">{t(`market.product.${section.key}`)}</h2>
              <p dir={section.key === "ingredients" ? "ltr" : "auto"} className={`mt-1 text-[14.5px] leading-relaxed whitespace-pre-line text-foreground ${section.key === "ingredients" ? "text-left" : "rtl:text-right"}`}>
                {section.body}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
