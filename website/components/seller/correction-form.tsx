"use client";

import { useCallback, useEffect, useState } from "react";

import { DialogFrame } from "@/components/market/dialog";
import { FIELD, PRIMARY } from "@/components/market/parts";
import { ApiError, type CorrectionDraft, postInit } from "@/lib/seller/api";
import { checkCorrectionForm, CORRECTION_FIELDS, CORRECTION_NOTE_MAX, type CorrectionField, type CorrectionProblem } from "@/neem/shared/marketplace/corrections";
import { INGREDIENTS_MAX, PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX } from "@/neem/shared/marketplace/listing";

import { AREA, Field, FieldError } from "./fields";
import { DraftWait } from "./offer-form";
import { sendTwice, useSeller, useShopData } from "./seller-context";

type State = { status: "loading" } | { status: "ready"; draft: CorrectionDraft } | { status: "error"; notFound: boolean };
type Props = { slug: string; onClose: () => void; onSent: () => void };

/** Suggests a fix to a product every shop shares: tick what is wrong and its field opens under it. Neem checks it first. */
export function CorrectionForm(props: Props) {
  const { t, w } = useSeller();
  const { api } = useShopData();
  const [state, setState] = useState<State>({ status: "loading" });
  const { slug } = props;
  const load = useCallback(
    () =>
      api<CorrectionDraft>(`my-shop/products/${encodeURIComponent(slug)}/correction`)
        .then((draft) => setState({ status: "ready", draft }))
        .catch((err: unknown) => setState({ status: "error", notFound: err instanceof ApiError && err.status === 404 })),
    [api, slug],
  );
  useEffect(() => {
    load();
  }, [load]);
  if (state.status === "ready") return <Editor {...props} draft={state.draft} />;
  return (
    <DialogFrame open wide onClose={props.onClose} title={t("market.correction.whatTitle")} closeLabel={w.close}>
      <DraftWait
        state={state}
        retry={() => {
          setState({ status: "loading" });
          load();
        }}
      />
    </DialogFrame>
  );
}

function Editor({ slug, draft, onClose, onSent }: Props & { draft: CorrectionDraft }) {
  const { t, w, locale, categories, say } = useSeller();
  const { api } = useShopData();
  const { product } = draft;
  const current = { name: product.name, categoryId: product.categoryId, description: product.description[locale] ?? "", ingredients: product.ingredients };
  const [form, setForm] = useState({ fields: [] as CorrectionField[], name: current.name, categoryId: current.categoryId, description: current.description, ingredients: current.ingredients.join(", "), note: "" });
  const set = (change: Partial<typeof form>) => setForm((now) => ({ ...now, ...change }));
  const [tried, setTried] = useState(false);
  const top = categories.filter((category) => !category.parentId);
  const { problems, clean } = checkCorrectionForm(form, locale, new Set(top.map((category) => category.id)), current);

  const send = () => {
    const id = `correction:${slug}`;
    say({ id, tone: "good", title: t("alerts.correctionSent"), body: t("alerts.correctionSentBody") });
    sendTwice(() => api(`my-shop/products/${encodeURIComponent(slug)}/correction`, postInit({ ...form, locale }))).catch((err: unknown) => {
      const code = err instanceof ApiError ? err.code : null;
      if (code === "too_many") say({ id, tone: "bad", title: t("alerts.correctionTooMany"), body: t("alerts.correctionTooManyBody") });
      else if (code === "invalid_correction" || code === "not_found") say({ id, tone: "bad", title: t("alerts.correctionRefused"), body: t("alerts.correctionRefusedBody", { product: product.name }) });
      else say({ id, tone: "bad", title: t("alerts.correctionFailed"), body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"), action: { label: t("alerts.retry"), run: send } });
    });
  };

  const problemText = (field: "name" | "category" | "description" | "ingredients", problem: CorrectionProblem) =>
    problem === "unchanged"
      ? t("market.correction.unchanged")
      : field === "name"
        ? t("market.newProduct.nameError")
        : field === "category"
          ? t("market.newProduct.categoryError")
          : problem === "missing"
            ? t(`market.correction.${field}Missing`)
            : t(`market.newProduct.${field}Error`);
  const error = (field: "name" | "category" | "description" | "ingredients") => tried && problems[field] && problemText(field, problems[field]);

  const inputs: Record<Exclude<CorrectionField, "other">, React.ReactNode> = {
    name: (
      <Field label={t("market.newProduct.name")} error={error("name")}>
        {(ids) => <input {...ids} dir="auto" value={form.name} onChange={(event) => set({ name: event.target.value })} maxLength={PRODUCT_NAME_MAX + 10} className={FIELD} />}
      </Field>
    ),
    category: (
      <Field label={t("market.newProduct.category")} error={error("category")}>
        {(ids) => (
          <select {...ids} value={form.categoryId} onChange={(event) => set({ categoryId: event.target.value })} className={FIELD}>
            {top.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        )}
      </Field>
    ),
    description: (
      <Field label={t("market.correction.fields.description")} error={error("description")}>
        {(ids) => <textarea {...ids} dir="auto" rows={4} value={form.description} onChange={(event) => set({ description: event.target.value })} maxLength={PRODUCT_DESCRIPTION_MAX + 20} className={AREA} />}
      </Field>
    ),
    ingredients: (
      <Field label={t("market.correction.fields.ingredients")} hint={t("market.newProduct.ingredientsHint")} error={error("ingredients")}>
        {(ids) => <textarea {...ids} dir="ltr" rows={4} value={form.ingredients} onChange={(event) => set({ ingredients: event.target.value })} maxLength={INGREDIENTS_MAX + 20} className={`${AREA} text-left`} />}
      </Field>
    ),
  };

  return (
    <DialogFrame
      open
      wide
      onClose={onClose}
      title={t("market.correction.whatTitle")}
      closeLabel={w.close}
      footer={
        <div className="flex justify-end">
          <button type="submit" form="correction" className={PRIMARY}>
            {t("market.correction.send")}
          </button>
        </div>
      }>
      <form
        id="correction"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (!clean) return;
          send();
          onSent();
        }}>
        <p className="text-[15px] leading-relaxed text-foreground-muted">{t("market.correction.whatSubtitle")}</p>
        {draft.open && <p className="mt-2 text-[14px] text-foreground">{t("market.correction.replaces")}</p>}
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {CORRECTION_FIELDS.map((field) => {
            const on = form.fields.includes(field);
            return (
              <li key={field} className="p-4">
                <label className="flex items-start gap-3">
                  <input type="checkbox" checked={on} onChange={() => set({ fields: on ? form.fields.filter((item) => item !== field) : [...form.fields, field] })} className="mt-0.5 size-5 shrink-0 accent-[var(--mark)]" />
                  <span>
                    <span className="block text-[15px] font-medium text-heading">{t(`market.correction.fields.${field}`)}</span>
                    <span className="block text-[13.5px] text-foreground-muted">{t(`market.correction.hints.${field}`)}</span>
                  </span>
                </label>
                {on && field !== "other" && <div className="mt-4">{inputs[field]}</div>}
              </li>
            );
          })}
        </ul>
        {tried && problems.fields && (
          <div className="mt-2">
            <FieldError>{t("market.correction.fieldsError")}</FieldError>
          </div>
        )}
        <Field label={t("market.correction.noteLabel")} hint={t(form.fields.includes("other") ? "market.correction.noteSubtitleOther" : "market.correction.noteSubtitle")} error={tried && problems.note && t(problems.note === "missing" ? "market.correction.noteRequired" : "market.correction.noteTooLong")} className="mt-5">
          {(ids) => <textarea {...ids} dir="auto" rows={2} value={form.note} onChange={(event) => set({ note: event.target.value })} placeholder={t("market.correction.notePlaceholder")} maxLength={CORRECTION_NOTE_MAX + 20} className={`${AREA} min-h-[76px] rtl:text-right`} />}
        </Field>
      </form>
    </DialogFrame>
  );
}
