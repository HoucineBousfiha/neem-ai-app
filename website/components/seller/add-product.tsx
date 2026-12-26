"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ArrowRightIcon, CameraIcon, CloseIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { CARD, FIELD, SECONDARY, Skeleton } from "@/components/market/parts";
import type { CatalogMatches, OfferDraft } from "@/lib/seller/api";
import type { Photo } from "@/lib/seller/photos";
import { usePhotoReading } from "@/lib/seller/product-draft";
import { PROFILE_CONCERNS } from "@/neem/lib/skin-concerns";
import {
  BENEFIT_MAX,
  BRAND_NAME_MAX,
  checkNewProductForm,
  INGREDIENTS_MAX,
  MAX_BENEFITS,
  MAX_PRODUCT_PHOTOS,
  MAX_VARIANTS,
  type NewProductField,
  OFFER_NOTE_MAX,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_NAME_MAX,
  USAGE_MAX,
  VARIANT_LABEL_MAX,
} from "@/neem/shared/marketplace/listing";
import { applyDraft, confirmDraft, type DraftField, type DraftValues, editDraft, newDraftForm } from "@/neem/shared/marketplace/product-draft";

import { AREA, Field, FieldError, StepFrame, useLeave } from "./fields";
import { DraftWait, OfferFields, PriceFields, type PriceLine, ProductLine, readLine, useOffer, useOfferDraft } from "./offer-form";
import { PhotosField } from "./photo-field";
import { CatalogMatchList, ProductPreview, ReadingNote, ReadingPhotos, ToConfirm } from "./product-draft-parts";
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
  // From a list brought in at once, the row's name.
  const asked = useSearchParams().get("name");
  const [query, setQuery] = useState(asked?.slice(0, 80) ?? "");
  const close = () => router.push(href("/seller/products"));
  const find = () => setMode({ kind: "find" });
  if (mode.kind === "offer") return <OfferStep slug={mode.slug} onBack={find} onClose={close} />;
  if (mode.kind === "new") return <NewProduct name={query.trim()} onBack={find} onPick={(slug) => setMode({ kind: "offer", slug })} onClose={close} />;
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
          <button type="button" onClick={onNew} className={`${CARD} group flex w-full items-center gap-4 p-4 text-start hover:border-mark hover:bg-highlight sm:p-5`}>
            <CameraIcon size={28} className="shrink-0 text-mark" />
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold text-heading">{t("market.newProduct.fromPhotosTitle")}</span>
              <span className="mt-0.5 block text-[14.5px] leading-relaxed text-foreground-muted">{t("market.newProduct.fromPhotosBody")}</span>
            </span>
            <ArrowRightIcon size={16} className="shrink-0 text-foreground-muted group-hover:text-mark rtl:-scale-x-100" />
          </button>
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
            <div className="mt-3">
              <CatalogMatchList products={products} onPick={onPick} />
            </div>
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

const STEPS = ["photos", "product", "details", "care", "sizes", "review"] as const;
type Step = (typeof STEPS)[number];
const FIELDS: Record<Step, NewProductField[]> = { photos: ["photos"], product: ["brand", "name", "category"], details: ["description", "ingredients"], care: ["benefits", "usage"], sizes: ["variants"], review: ["note"] };
/** What Neem filled in and the seller still has to confirm, by step. */
const CHECKS: Partial<Record<Step, DraftField[]>> = { product: ["brand", "name", "category"], details: ["description", "ingredients"], care: ["benefits", "concerns", "usage"] };
type Size = PriceLine & { key: number; label: string };
const NO_SIZE = { label: "", price: "", compareAtPrice: "", stock: "" };

/**
 * A product the catalog doesn't have, with the AI Product Studio (PLAN.md 7.6): Neem reads the photos,
 * offers the catalog's product when it knows it, else fills in the steps. What it isn't sure of must be
 * confirmed; without an answer the seller fills them in.
 */
function NewProduct({ name, onBack, onPick, onClose }: StepProps & { name: string; onPick: (slug: string) => void }) {
  const { t, categories } = useSeller();
  const { sendProduct } = useShopData();
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState<Step | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  // The seller's own order is kept, whatever Neem suggests.
  const [ownOrder, setOwnOrder] = useState(false);
  const [form, setForm] = useState(() => newDraftForm(name));
  const { values } = form;
  const edit = (field: DraftField, change: Partial<DraftValues>) => setForm((now) => editDraft(now, field, change));
  const [note, setNote] = useState("");
  const [sizes, setSizes] = useState<Size[]>([{ ...NO_SIZE, key: 0 }]);
  const setSize = (key: number, change: Partial<Size>) => setSizes((now) => now.map((size) => (size.key === key ? { ...size, ...change } : size)));
  const [isNew, setIsNew] = useState(false);
  const { reading, read, byHand } = usePhotoReading(({ draft }, from) => {
    setForm((now) => applyDraft(now, draft));
    setIsNew(false);
    if (draft.sizes.length > 0) setSizes((now) => (now.every((size) => !size.label && !size.price) ? draft.sizes.map((label, key) => ({ ...NO_SIZE, key, label })) : now));
    if (ownOrder) return;
    const best = draft.photoOrder.map((at) => from[at]!.id);
    setPhotos((now) => (now.every((photo) => best.includes(photo.id)) ? [...now].sort((a, b) => best.indexOf(a.id) - best.indexOf(b.id)) : now));
  });
  const top = categories.filter((category) => !category.parentId);
  const category = top.find((item) => item.id === values.categoryId);

  const { problems, clean } = checkNewProductForm(
    // Photos are counted here; the server checks the files themselves once they are uploaded.
    { ...values, note, photos: photos.map((photo) => photo.id), variants: sizes.map((size) => ({ label: size.label, ...readLine(size) })) },
    new Set(top.map((item) => item.id)),
  );
  const step = STEPS[index]!;
  const show = tried === step;
  const wrong = FIELDS[step].some((field) => problems[field]) || (step === "sizes" && Object.keys(problems).some((key) => key.startsWith("variant:")));
  const unconfirmed = (CHECKS[step] ?? []).some((field) => form.check.includes(field));
  const toConfirm = (field: DraftField, label: string) => form.check.includes(field) && <ToConfirm field={label} missed={show} onConfirm={() => setForm((now) => confirmDraft(now, field))} />;
  const matches = step === "product" && !isNew && reading.status === "done" ? reading.answer.matches : [];
  const waiting = step === "product" && reading.status === "reading";
  const { tryLeave, question } = useLeave(photos.length > 0 || !!values.brandName || !!values.categoryId || !!values.description, onClose);
  const go = (to: number) => {
    setIndex(to);
    window.scrollTo(0, 0);
  };
  const last = index === STEPS.length - 1;
  const skippable = (step === "details" && !values.description.trim() && !values.ingredients.trim()) || (step === "care" && !values.benefits.trim() && !values.usage.trim() && values.concerns.length === 0);

  return (
    <>
      <StepFrame
        step={index + 1}
        total={STEPS.length}
        title={t(matches.length > 0 ? "market.newProduct.draft.matchTitle" : `market.newProduct.${step}Title`)}
        subtitle={t(matches.length > 0 ? "market.newProduct.draft.matchBody" : `market.newProduct.${step}Subtitle`)}
        onBack={index > 0 ? () => go(index - 1) : photos.length === 0 ? onBack : undefined}
        onClose={tryLeave}
        next={waiting ? t("market.newProduct.draft.byHand") : matches.length > 0 ? t("market.newProduct.draft.noneOfThese") : last ? t("market.newProduct.send") : skippable ? t("market.newProduct.skip") : undefined}
        quiet={waiting || matches.length > 0}
        error={!waiting && matches.length === 0 && show && (wrong ? t("market.myShop.fixFields") : unconfirmed && t("market.newProduct.draft.confirmAll"))}
        onNext={() => {
          if (waiting) return byHand();
          if (matches.length > 0) return setIsNew(true);
          if (wrong || unconfirmed) return setTried(step);
          if (step === "photos") void read(photos);
          if (!last) go(index + 1);
          else if (clean) {
            sendProduct(clean, photos, category?.icon ?? null);
            onClose();
          }
        }}>
        {step === "photos" && (
          <>
            <PhotosField photos={photos} onChange={setPhotos} onMain={() => setOwnOrder(true)} max={MAX_PRODUCT_PHOTOS} invalid={show && !!problems.photos} />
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
        {waiting && <ReadingPhotos photos={photos} />}
        {matches.length > 0 && <CatalogMatchList products={matches} onPick={onPick} />}
        {step === "product" && !waiting && matches.length === 0 && <ReadingNote reading={reading} />}
        {step === "product" && !waiting && matches.length === 0 && (
          <div className={`${CARD} grid gap-5 p-5 sm:p-6`}>
            <div>
              <BrandField id={values.brandId} value={values.brandName} onChange={(brandName, brandId) => edit("brand", { brandName, brandId })} error={show && problems.brand && t("market.newProduct.brandError")} />
              {toConfirm("brand", t("market.newProduct.brand"))}
            </div>
            <div>
              <Field label={t("market.newProduct.name")} error={show && problems.name && t("market.newProduct.nameError")}>
                {(ids) => <input {...ids} dir="auto" value={values.name} onChange={(event) => edit("name", { name: event.target.value })} placeholder={t("market.newProduct.namePlaceholder")} maxLength={PRODUCT_NAME_MAX + 10} autoComplete="off" className={`${FIELD} rtl:text-right`} />}
              </Field>
              {toConfirm("name", t("market.newProduct.name"))}
            </div>
            <div>
              <Field label={t("market.newProduct.category")} error={show && problems.category && t("market.newProduct.categoryError")}>
                {(ids) => (
                  <select {...ids} value={values.categoryId} onChange={(event) => edit("category", { categoryId: event.target.value })} className={FIELD}>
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
              {toConfirm("category", t("market.newProduct.category"))}
            </div>
          </div>
        )}
        {step === "details" && (
          <div className={`${CARD} grid gap-5 p-5 sm:p-6`}>
            <div>
              <Field label={t("market.newProduct.description")} error={show && problems.description && t("market.newProduct.descriptionError")}>
                {(ids) => <textarea {...ids} dir="auto" rows={5} value={values.description} onChange={(event) => edit("description", { description: event.target.value })} placeholder={t("market.newProduct.descriptionPlaceholder")} maxLength={PRODUCT_DESCRIPTION_MAX + 20} className={`${AREA} rtl:text-right`} />}
              </Field>
              {toConfirm("description", t("market.newProduct.description"))}
            </div>
            <div>
              <Field label={t("market.newProduct.ingredients")} hint={t("market.newProduct.ingredientsHint")} error={show && problems.ingredients && t("market.newProduct.ingredientsError")}>
                {(ids) => <textarea {...ids} dir="ltr" rows={5} value={values.ingredients} onChange={(event) => edit("ingredients", { ingredients: event.target.value })} placeholder="Aqua, Glycerin, Niacinamide…" maxLength={INGREDIENTS_MAX + 20} spellCheck={false} className={`${AREA} text-left`} />}
              </Field>
              {toConfirm("ingredients", t("market.newProduct.ingredients"))}
            </div>
          </div>
        )}
        {step === "care" && (
          <div className={`${CARD} grid gap-5 p-5 sm:p-6`}>
            <div>
              <Field label={t("market.newProduct.benefits")} hint={t("market.newProduct.benefitsHint")} error={show && problems.benefits && t("market.newProduct.benefitsError")}>
                {(ids) => <textarea {...ids} dir="auto" rows={4} value={values.benefits} onChange={(event) => edit("benefits", { benefits: event.target.value })} placeholder={t("market.newProduct.benefitsPlaceholder")} maxLength={MAX_BENEFITS * BENEFIT_MAX + 20} className={`${AREA} rtl:text-right`} />}
              </Field>
              {toConfirm("benefits", t("market.newProduct.benefits"))}
            </div>
            <fieldset>
              <legend className="text-[14px] font-medium text-heading">{t("market.newProduct.concerns")}</legend>
              <p className="mt-0.5 text-[13px] text-foreground-muted">{t("market.newProduct.concernsHint")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {PROFILE_CONCERNS.map((concern) => {
                  const chosen = values.concerns.includes(concern);
                  return (
                    <label key={concern} className={`flex h-10 items-center rounded-full border px-4 text-[14px] font-medium outline-mark has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${chosen ? "border-brand bg-brand text-on-brand" : "border-line bg-surface-muted text-heading hover:border-mark hover:bg-highlight"}`}>
                      <input type="checkbox" checked={chosen} onChange={() => edit("concerns", { concerns: chosen ? values.concerns.filter((item) => item !== concern) : [...values.concerns, concern] })} className="sr-only" />
                      {t(`skinConcerns.${concern}`)}
                    </label>
                  );
                })}
              </div>
              {toConfirm("concerns", t("market.newProduct.concerns"))}
            </fieldset>
            <div>
              <Field label={t("market.newProduct.usage")} error={show && problems.usage && t("market.newProduct.usageError")}>
                {(ids) => <textarea {...ids} dir="auto" rows={3} value={values.usage} onChange={(event) => edit("usage", { usage: event.target.value })} placeholder={t("market.newProduct.usagePlaceholder")} maxLength={USAGE_MAX + 20} className={`${AREA} rtl:text-right`} />}
              </Field>
              {toConfirm("usage", t("market.newProduct.usage"))}
            </div>
          </div>
        )}
        {step === "sizes" && (
          <div className="space-y-4">
            {sizes.map((size, i) => {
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
                    {sizes.length > 1 && (
                      <button type="button" onClick={() => setSizes((now) => now.filter((item) => item.key !== size.key))} aria-label={t("market.newProduct.removeSize")} title={t("market.newProduct.removeSize")} className="flex size-12 shrink-0 items-center justify-center rounded-full text-foreground-muted hover:bg-danger/10 hover:text-danger">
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
            {sizes.length < MAX_VARIANTS && (
              <button type="button" onClick={() => setSizes((now) => [...now, { ...NO_SIZE, key: Math.max(...now.map((size) => size.key)) + 1 }])} className={SECONDARY}>
                <PlusIcon size={16} />
                {t("market.newProduct.addSize")}
              </button>
            )}
          </div>
        )}
        {step === "review" && clean && (
          <div className="space-y-5">
            <ProductPreview
              product={clean}
              category={category?.name ?? ""}
              photos={photos}
              onMain={(id) => {
                setOwnOrder(true);
                setPhotos((now) => [...now.filter((photo) => photo.id === id), ...now.filter((photo) => photo.id !== id)]);
              }}
            />
            <Field label={t("market.listing.note")} error={show && problems.note && t("market.listing.noteError")}>
              {(ids) => <textarea {...ids} dir="auto" rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("market.listing.notePlaceholder")} maxLength={OFFER_NOTE_MAX + 20} className={`${AREA} min-h-[76px] rtl:text-right`} />}
            </Field>
            <p className="rounded-xl bg-highlight px-4 py-3 text-[14.5px] leading-relaxed text-heading">{t("market.newProduct.reviewNote")}</p>
            {reading.status === "done" && reading.answer.draft.simulatable && <p className="text-[14.5px] leading-relaxed text-foreground-muted">{t("market.newProduct.draft.simulate")}</p>}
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
