"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ArrowRightIcon, CloseIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { CARD, FIELD, SECONDARY, Skeleton } from "@/components/market/parts";
import type { CatalogMatches, OfferDraft } from "@/lib/seller/api";
import type { Photo } from "@/lib/seller/photos";
import {
  BRAND_NAME_MAX,
  checkNewProductForm,
  INGREDIENTS_MAX,
  MAX_PRODUCT_PHOTOS,
  MAX_VARIANTS,
  type NewProductField,
  OFFER_NOTE_MAX,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_NAME_MAX,
  VARIANT_LABEL_MAX,
} from "@/neem/shared/marketplace/listing";
import { formatMad } from "@/neem/shared/marketplace/money";

import { AREA, Field, FieldError, StepFrame, useLeave } from "./fields";
import { DraftWait, OfferFields, PriceFields, type PriceLine, ProductLine, readLine, useOffer, useOfferDraft } from "./offer-form";
import { Pill, Thumb } from "./parts";
import { PhotosField } from "./photo-field";
import { useSeller, useShopData } from "./seller-context";

type Mode = { kind: "find" } | { kind: "offer"; slug: string } | { kind: "new" };

/**
 * Add a product (PLAN.md 7.6), over the whole page: find it in Neem's catalog and set a price and
 * stock, or, when Neem doesn't have it, describe it in steps for Neem to check.
 */
export function AddProduct() {
  const { href } = useSeller();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "find" });
  const [query, setQuery] = useState("");
  const close = () => router.push(href("/seller/products"));
  const find = () => setMode({ kind: "find" });
  if (mode.kind === "offer") return <OfferStep slug={mode.slug} onBack={find} onClose={close} />;
  if (mode.kind === "new") return <NewProduct name={query.trim()} onBack={find} onClose={close} />;
  return <FindStep query={query} setQuery={setQuery} onPick={(slug) => setMode({ kind: "offer", slug })} onNew={() => setMode({ kind: "new" })} onClose={close} />;
}

/** Catalog products and brands like what was typed; the last answer stays while the next one comes. */
function useCatalog(query: string) {
  const { api } = useShopData();
  const [result, setResult] = useState<{ q: string; matches: CatalogMatches } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let gone = false;
    const timer = setTimeout(() => {
      api<CatalogMatches>(`my-shop/catalog?q=${encodeURIComponent(q)}`)
        .then((matches) => {
          if (gone) return;
          setResult({ q, matches });
          setFailed(null);
        })
        .catch(() => !gone && setFailed(q));
    }, 220);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [api, q]);
  if (q.length < 2) return { status: "idle" as const, matches: null };
  if (result?.q === q) return { status: "ready" as const, matches: result.matches };
  if (failed === q) return { status: "error" as const, matches: null };
  return { status: "loading" as const, matches: result?.matches ?? null };
}

function FindStep({ query, setQuery, onPick, onNew, onClose }: { query: string; setQuery: (query: string) => void; onPick: (slug: string) => void; onNew: () => void; onClose: () => void }) {
  const { t, w } = useSeller();
  const { status, matches } = useCatalog(query);
  const products = matches?.products ?? [];
  return (
    <StepFrame step={1} total={2} title={t("market.listing.findTitle")} subtitle={t("market.listing.findSubtitle")} onClose={onClose}>
      <label className="relative block">
        <span className="sr-only">{t("market.listing.findPlaceholder")}</span>
        <SearchIcon size={20} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-foreground-muted" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("market.listing.findPlaceholder")}
          autoComplete="off"
          maxLength={80}
          className={`${FIELD} h-14 ps-12 text-[16px]`}
        />
      </label>
      <div aria-live="polite" className="mt-5">
        {status === "idle" ? (
          <p className="text-[15px] text-foreground-muted">{t("market.listing.findHint")}</p>
        ) : status === "error" ? (
          <p className="text-[15px] text-danger">{t("market.listing.findFailed")}</p>
        ) : status === "loading" && products.length === 0 ? (
          <div role="status" aria-label={w.loading} className="space-y-3">
            <Skeleton className="h-[76px] rounded-xl" />
            <Skeleton className="h-[76px] rounded-xl" />
            <Skeleton className="h-[76px] rounded-xl" />
          </div>
        ) : products.length === 0 ? (
          <p className="text-[15px] text-foreground">{t("market.listing.noMatch", { query: query.trim() })}</p>
        ) : (
          <>
            <h2 className="text-[16px] font-semibold text-heading">{t("market.listing.isItOne")}</h2>
            <ul className={`${CARD} mt-3 divide-y divide-line overflow-hidden`}>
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
          </>
        )}
      </div>
      {(status === "ready" || status === "error") && (
        <button type="button" onClick={onNew} className={`${SECONDARY} mt-5`}>
          {t(products.length > 0 ? "market.listing.notInList" : "market.listing.add")}
        </button>
      )}
    </StepFrame>
  );
}

type StepProps = { onBack: () => void; onClose: () => void };

function OfferStep({ slug, onBack, onClose }: StepProps & { slug: string }) {
  const { t } = useSeller();
  const { state, retry } = useOfferDraft(slug);
  if (state.status === "ready") return <OfferStepForm draft={state.draft} onBack={onBack} onClose={onClose} />;
  return (
    <StepFrame step={2} total={2} title={t("market.listing.priceTitle")} subtitle={t("market.listing.priceSubtitle")} onBack={onBack} onClose={onClose}>
      <DraftWait state={state} retry={retry} />
    </StepFrame>
  );
}

function OfferStepForm({ draft, onBack, onClose }: StepProps & { draft: OfferDraft }) {
  const { t } = useSeller();
  const { saveOffer } = useShopData();
  const form = useOffer(draft);
  const [tried, setTried] = useState(false);
  const { tryLeave, question } = useLeave(form.dirty, onClose);
  return (
    <>
      <StepFrame
        step={2}
        total={2}
        title={t(draft.offer ? "market.listing.editTitle" : "market.listing.priceTitle")}
        subtitle={t("market.listing.priceSubtitle")}
        onBack={onBack}
        onClose={tryLeave}
        next={t(draft.offer ? "market.myShop.save" : "market.listing.putOnSale")}
        error={tried && !form.clean && t("market.myShop.fixFields")}
        onNext={() => {
          setTried(true);
          if (!form.clean) return;
          saveOffer(draft, form.clean);
          onClose();
        }}>
        <div className="space-y-5">
          <ProductLine product={draft.product} />
          <OfferFields form={form} show={tried} />
        </div>
      </StepFrame>
      {question}
    </>
  );
}

const STEPS = ["photos", "product", "details", "sizes", "review"] as const;
type Step = (typeof STEPS)[number];
const FIELDS: Record<Step, NewProductField[]> = { photos: ["photos"], product: ["brand", "name", "category"], details: ["description", "ingredients"], sizes: ["variants"], review: ["note"] };
type Size = PriceLine & { key: number; label: string };
const NO_SIZE = { label: "", price: "", compareAtPrice: "", stock: "" };

function NewProduct({ name, onBack, onClose }: StepProps & { name: string }) {
  const { t, categories } = useSeller();
  const { sendProduct } = useShopData();
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState<Step | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [values, setValues] = useState({ brandId: null as string | null, brandName: "", name, categoryId: "", description: "", ingredients: "", note: "", sizes: [{ ...NO_SIZE, key: 0 }] as Size[] });
  const set = (change: Partial<typeof values>) => setValues((now) => ({ ...now, ...change }));
  const setSize = (key: number, change: Partial<Size>) => set({ sizes: values.sizes.map((size) => (size.key === key ? { ...size, ...change } : size)) });
  const top = categories.filter((category) => !category.parentId);
  const category = top.find((item) => item.id === values.categoryId);

  const { problems, clean } = checkNewProductForm(
    // Photos are counted here; the server checks the files themselves once they are uploaded.
    { ...values, photos: photos.map((photo) => photo.id), variants: values.sizes.map((size) => ({ label: size.label, ...readLine(size) })) },
    new Set(top.map((item) => item.id)),
  );
  const step = STEPS[index]!;
  const show = tried === step;
  const wrong = FIELDS[step].some((field) => problems[field]) || (step === "sizes" && Object.keys(problems).some((key) => key.startsWith("variant:")));
  const { tryLeave, question } = useLeave(photos.length > 0 || !!values.brandName || !!values.categoryId || !!values.description, onClose);
  const go = (to: number) => {
    setIndex(to);
    window.scrollTo(0, 0);
  };
  const last = index === STEPS.length - 1;

  return (
    <>
      <StepFrame
        step={index + 1}
        total={STEPS.length}
        title={t(`market.newProduct.${step}Title`)}
        subtitle={t(`market.newProduct.${step}Subtitle`)}
        onBack={index > 0 ? () => go(index - 1) : photos.length === 0 ? onBack : undefined}
        onClose={tryLeave}
        next={last ? t("market.newProduct.send") : step === "details" && !values.description.trim() && !values.ingredients.trim() ? t("market.newProduct.skip") : undefined}
        error={show && wrong && t("market.myShop.fixFields")}
        onNext={() => {
          if (wrong) setTried(step);
          else if (!last) go(index + 1);
          else if (clean) {
            sendProduct(clean, values.ingredients, photos, category?.icon ?? null);
            onClose();
          }
        }}>
        {step === "photos" && (
          <>
            <PhotosField photos={photos} onChange={setPhotos} max={MAX_PRODUCT_PHOTOS} invalid={show && !!problems.photos} />
            {show && problems.photos && (
              <div className="mt-2">
                <FieldError>{t("market.newProduct.photosError")}</FieldError>
              </div>
            )}
            <ul className="mt-5 list-disc space-y-1.5 ps-5 text-[14.5px] text-foreground-muted marker:text-mark">
              <li>{t("market.newProduct.tipLight")}</li>
              <li>{t("market.newProduct.tipLabel")}</li>
            </ul>
          </>
        )}
        {step === "product" && (
          <div className={`${CARD} grid gap-5 p-5 sm:p-6`}>
            <BrandField id={values.brandId} value={values.brandName} onChange={(brandName, brandId) => set({ brandName, brandId })} error={show && problems.brand && t("market.newProduct.brandError")} />
            <Field label={t("market.newProduct.name")} error={show && problems.name && t("market.newProduct.nameError")}>
              {(ids) => <input {...ids} dir="auto" value={values.name} onChange={(event) => set({ name: event.target.value })} placeholder={t("market.newProduct.namePlaceholder")} maxLength={PRODUCT_NAME_MAX + 10} autoComplete="off" className={`${FIELD} rtl:text-right`} />}
            </Field>
            <Field label={t("market.newProduct.category")} error={show && problems.category && t("market.newProduct.categoryError")}>
              {(ids) => (
                <select {...ids} value={values.categoryId} onChange={(event) => set({ categoryId: event.target.value })} className={FIELD}>
                  <option value="" disabled>
                    {t("market.newProduct.categoryError").replace(/\.$/, "")}
                  </option>
                  {top.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        )}
        {step === "details" && (
          <div className={`${CARD} grid gap-5 p-5 sm:p-6`}>
            <Field label={t("market.newProduct.description")} error={show && problems.description && t("market.newProduct.descriptionError")}>
              {(ids) => <textarea {...ids} dir="auto" rows={5} value={values.description} onChange={(event) => set({ description: event.target.value })} placeholder={t("market.newProduct.descriptionPlaceholder")} maxLength={PRODUCT_DESCRIPTION_MAX + 20} className={`${AREA} rtl:text-right`} />}
            </Field>
            <Field label={t("market.newProduct.ingredients")} hint={t("market.newProduct.ingredientsHint")} error={show && problems.ingredients && t("market.newProduct.ingredientsError")}>
              {(ids) => <textarea {...ids} dir="ltr" rows={5} value={values.ingredients} onChange={(event) => set({ ingredients: event.target.value })} placeholder="Aqua, Glycerin, Niacinamide…" maxLength={INGREDIENTS_MAX + 20} spellCheck={false} className={`${AREA} text-left`} />}
            </Field>
          </div>
        )}
        {step === "sizes" && (
          <div className="space-y-4">
            {values.sizes.map((size, i) => {
              const problem = show && problems[`variant:${i}`];
              return (
                <fieldset key={size.key} className={`${CARD} p-4 sm:p-5`}>
                  <legend className="sr-only">{size.label || t("market.newProduct.size")}</legend>
                  <div className="flex items-end gap-3">
                    <Field label={t("market.newProduct.size")} className="flex-1">
                      {(ids) => (
                        <input
                          {...ids}
                          {...(problem === "label" || problem === "duplicate" ? { "aria-invalid": true as const } : {})}
                          dir="auto"
                          value={size.label}
                          onChange={(event) => setSize(size.key, { label: event.target.value })}
                          placeholder={t("market.newProduct.sizePlaceholder")}
                          maxLength={VARIANT_LABEL_MAX + 5}
                          autoComplete="off"
                          className={`${FIELD} rtl:text-right`}
                        />
                      )}
                    </Field>
                    {values.sizes.length > 1 && (
                      <button type="button" onClick={() => set({ sizes: values.sizes.filter((item) => item.key !== size.key) })} aria-label={t("market.newProduct.removeSize")} title={t("market.newProduct.removeSize")} className="flex size-12 shrink-0 items-center justify-center rounded-full text-foreground-muted hover:bg-danger/10 hover:text-danger">
                        <CloseIcon size={18} />
                      </button>
                    )}
                  </div>
                  <div className="mt-4">
                    <PriceFields line={size} onChange={(change) => setSize(size.key, change)} problem={problem} />
                  </div>
                </fieldset>
              );
            })}
            {values.sizes.length < MAX_VARIANTS && (
              <button type="button" onClick={() => set({ sizes: [...values.sizes, { ...NO_SIZE, key: Math.max(...values.sizes.map((size) => size.key)) + 1 }] })} className={SECONDARY}>
                <PlusIcon size={16} />
                {t("market.newProduct.addSize")}
              </button>
            )}
          </div>
        )}
        {step === "review" && clean && (
          <div className="space-y-5">
            <Review photo={photos[0]} brand={clean.brandName} name={clean.name} category={category?.name ?? ""} sizes={clean.variants} />
            <Field label={t("market.listing.note")} error={show && problems.note && t("market.listing.noteError")}>
              {(ids) => <textarea {...ids} dir="auto" rows={2} value={values.note} onChange={(event) => set({ note: event.target.value })} placeholder={t("market.listing.notePlaceholder")} maxLength={OFFER_NOTE_MAX + 20} className={`${AREA} min-h-[76px] rtl:text-right`} />}
            </Field>
            <p className="rounded-xl bg-highlight px-4 py-3 text-[14.5px] leading-relaxed text-heading">{t("market.newProduct.reviewNote")}</p>
          </div>
        )}
      </StepFrame>
      {question}
    </>
  );
}

/** The brand as typed, with Neem's own offered under it, so the same brand isn't written twice. */
function BrandField({ id, value, onChange, error }: { id: string | null; value: string; onChange: (name: string, id: string | null) => void; error?: string | false }) {
  const { t } = useSeller();
  const { status, matches } = useCatalog(id ? "" : value);
  const brands = status === "idle" ? [] : (matches?.brands ?? []);
  const isNew = !id && status === "ready" && value.trim().length > 1 && !brands.some((brand) => brand.name.toLowerCase() === value.trim().toLowerCase());
  return (
    <div>
      <Field label={t("market.newProduct.brand")} error={error} hint={isNew && brands.length === 0 ? t("market.newProduct.newBrandHint", { brand: value.trim() }) : undefined}>
        {(ids) => <input {...ids} dir="auto" value={value} onChange={(event) => onChange(event.target.value, null)} placeholder={t("market.newProduct.brandPlaceholder")} maxLength={BRAND_NAME_MAX} autoComplete="off" className={`${FIELD} rtl:text-right`} />}
      </Field>
      {brands.length > 0 && (
        <ul aria-label={t("market.newProduct.brand")} className="mt-2 flex flex-wrap gap-2">
          {brands.slice(0, 6).map((brand) => (
            <li key={brand.id}>
              <button type="button" onClick={() => onChange(brand.name, brand.id)} className="h-9 rounded-full border border-line bg-surface-muted px-4 text-[14px] font-medium text-heading hover:border-mark hover:bg-highlight">
                {brand.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Review({ photo, brand, name, category, sizes }: { photo?: Photo; brand: string; name: string; category: string; sizes: { label: string; price: number; compareAtPrice: number | null; stock: number }[] }) {
  const { t, locale } = useSeller();
  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex items-center gap-4 p-4 sm:p-5">
        <Thumb imagePath={null} photo={photo?.url} size={88} />
        <div className="min-w-0">
          <p className="text-[14px] text-foreground-muted">{brand}</p>
          <p dir="auto" className="text-[17px] leading-snug font-semibold text-heading rtl:text-right">
            {name}
          </p>
          <p className="mt-1 text-[14px] text-foreground-muted">{category}</p>
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {sizes.map((size) => (
          <li key={size.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-[14.5px] sm:px-5">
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
  );
}
