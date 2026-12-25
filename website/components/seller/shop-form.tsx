"use client";

import { useState } from "react";

import { CloseIcon, PlusIcon } from "@/components/icons";
import { CARD, FIELD, SECONDARY } from "@/components/market/parts";
import type { MyShop } from "@/lib/seller/api";
import { madText, parseMadText } from "@/neem/shared/marketplace/listing";
import { pickLocalized } from "@/neem/shared/marketplace/localized";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";
import { RETURN_WINDOW_DAYS } from "@/neem/shared/marketplace/returns";
import { checkShopForm, MAX_DELIVERY_ZONES, MAX_ETA_DAYS, SHOP_BIO_MAX, SHOP_NAME_MAX, type ShopFormField } from "@/neem/shared/marketplace/shop-form";

import { Amount, AREA, Field, FieldError, StepFrame, Switch, useLeave } from "./fields";
import { useSeller, useShopData } from "./seller-context";

type ZoneDraft = { cityId: string; fee: string; freeOver: string; etaDays: number | null };

/** The shop as typed, with what is wrong with it: opening one (in steps) and editing it (on one page) share it. */
export function useShopFields(existing: MyShop | null) {
  const { locale, cities } = useSeller();
  const [start] = useState(() => ({
    name: existing?.name ?? "",
    cityId: existing?.cityId ?? "",
    bio: existing ? pickLocalized(existing.bio, locale) : "",
    phone: existing?.phone ? formatMoroccanPhone(existing.phone) : "",
    sameWhatsapp: !existing?.whatsapp || existing.whatsapp === existing.phone,
    whatsapp: existing?.whatsapp && existing.whatsapp !== existing.phone ? formatMoroccanPhone(existing.whatsapp) : "",
    instagram: existing?.instagram ? `@${existing.instagram}` : "",
    zones: (existing?.zones ?? []).map((zone): ZoneDraft => ({ cityId: zone.cityId, fee: madText(zone.fee), freeOver: madText(zone.freeOver), etaDays: zone.etaDays })),
    accepted: existing?.returnPolicyAccepted ?? false,
  }));
  const [values, setValues] = useState(start);
  const set = (change: Partial<typeof start>) => setValues((now) => ({ ...now, ...change }));
  const { problems, clean } = checkShopForm(
    {
      name: values.name,
      cityId: values.cityId,
      phone: values.phone,
      whatsapp: values.sameWhatsapp ? null : values.whatsapp,
      instagram: values.instagram,
      bio: values.bio,
      zones: values.zones.map((zone) => ({ cityId: zone.cityId, fee: parseMadText(zone.fee) ?? Number.NaN, freeOver: parseMadText(zone.freeOver), etaDays: zone.etaDays })),
      returnPolicyAccepted: values.accepted,
    },
    new Set(cities.map((city) => city.id)),
  );
  return { values, set, problems, clean, dirty: JSON.stringify(values) !== JSON.stringify(start) };
}

type Fields = ReturnType<typeof useShopFields>;
/** `show`: the owner tried to go on, so say what's wrong. */
type Part = { form: Fields; show: boolean };

export function IdentityFields({ form: { values, set, problems }, show }: Part) {
  const { t, cities } = useSeller();
  return (
    <div className="grid gap-5">
      <Field label={t("market.myShop.name")} error={show && problems.name && t("market.myShop.nameError")}>
        {(ids) => <input {...ids} dir="auto" value={values.name} onChange={(event) => set({ name: event.target.value })} placeholder={t("market.myShop.namePlaceholder")} maxLength={SHOP_NAME_MAX + 10} autoComplete="organization" className={`${FIELD} rtl:text-right`} />}
      </Field>
      <Field label={t("market.myShop.city")} error={show && problems.city && t("market.myShop.cityError")}>
        {(ids) => (
          <select
            {...ids}
            value={values.cityId}
            onChange={(event) => {
              const cityId = event.target.value;
              // The shop's own city is where most shops deliver first.
              set({ cityId, ...(values.zones.length === 0 && cityId ? { zones: [{ cityId, fee: "", freeOver: "", etaDays: null }] } : {}) });
            }}
            className={FIELD}>
            <option value="" disabled>
              {t("market.myShop.cityPlaceholder")}
            </option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label={t("market.myShop.bio")} error={show && problems.bio && t("market.myShop.bioError")} hint={`${values.bio.trim().length} / ${SHOP_BIO_MAX}`}>
        {(ids) => <textarea {...ids} dir="auto" rows={3} value={values.bio} onChange={(event) => set({ bio: event.target.value })} placeholder={t("market.myShop.bioPlaceholder")} maxLength={SHOP_BIO_MAX + 20} className={`${AREA} rtl:text-right`} />}
      </Field>
    </div>
  );
}

export function ContactFields({ form: { values, set, problems }, show }: Part) {
  const { t } = useSeller();
  const number = `${FIELD} text-left tabular-nums`;
  return (
    <div className="grid gap-5">
      <Field label={t("market.myShop.phone")} hint={t("market.myShop.phoneHint")} error={show && problems.phone && t("market.myShop.phoneError")}>
        {(ids) => <input {...ids} type="tel" dir="ltr" value={values.phone} onChange={(event) => set({ phone: event.target.value })} placeholder="06 12 34 56 78" maxLength={20} autoComplete="tel" className={number} />}
      </Field>
      <Switch checked={values.sameWhatsapp} onChange={(sameWhatsapp) => set({ sameWhatsapp })} label={t("market.myShop.sameWhatsapp")} />
      {!values.sameWhatsapp && (
        <Field label={t("market.myShop.whatsappNumber")} error={show && problems.whatsapp && t("market.myShop.phoneError")}>
          {(ids) => <input {...ids} type="tel" dir="ltr" value={values.whatsapp} onChange={(event) => set({ whatsapp: event.target.value })} placeholder="06 12 34 56 78" maxLength={20} className={number} />}
        </Field>
      )}
      <Field label={t("market.myShop.instagramOptional")} error={show && problems.instagram && t("market.myShop.instagramError")}>
        {(ids) => <input {...ids} dir="ltr" value={values.instagram} onChange={(event) => set({ instagram: event.target.value })} placeholder="@" maxLength={80} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${FIELD} text-left`} />}
      </Field>
    </div>
  );
}

export function DeliveryFields({ form: { values, set, problems }, show }: Part) {
  const { t, w, cities, cityName } = useSeller();
  const change = (cityId: string, next: Partial<ZoneDraft>) => set({ zones: values.zones.map((zone) => (zone.cityId === cityId ? { ...zone, ...next } : zone)) });
  const wrongFee = (text: string, need: boolean) => show && problems.zones === "fee" && (need ? !Number.isFinite(parseMadText(text) ?? Number.NaN) : Number.isNaN(parseMadText(text) ?? 0));
  const left = cities.filter((city) => !values.zones.some((zone) => zone.cityId === city.id));
  return (
    <div>
      <ul className="divide-y divide-line">
        {values.zones.map((zone) => (
          <li key={zone.cityId} className="py-5 first:pt-0">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-heading">{cityName(zone.cityId)}</h3>
              <button type="button" onClick={() => set({ zones: values.zones.filter((other) => other.cityId !== zone.cityId) })} aria-label={t("market.myShop.removeCity", { city: cityName(zone.cityId) })} title={t("market.myShop.removeCity", { city: cityName(zone.cityId) })} className="flex size-10 items-center justify-center rounded-full text-foreground-muted hover:bg-danger/10 hover:text-danger">
                <CloseIcon size={17} />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
              <Field label={t("market.myShop.fee")}>{(ids) => <Amount ids={{ ...ids, ...(wrongFee(zone.fee, true) ? { "aria-invalid": true as const } : {}) }} value={zone.fee} onChange={(fee) => change(zone.cityId, { fee })} placeholder="20" />}</Field>
              <Field label={t("market.myShop.freeOver")}>{(ids) => <Amount ids={{ ...ids, ...(wrongFee(zone.freeOver, false) ? { "aria-invalid": true as const } : {}) }} value={zone.freeOver} onChange={(freeOver) => change(zone.cityId, { freeOver })} placeholder={t("market.myShop.optional")} />}</Field>
              <Field label={w.days} className="max-sm:col-span-2">
                {(ids) => (
                  <select {...ids} value={zone.etaDays ?? ""} onChange={(event) => change(zone.cityId, { etaDays: event.target.value ? Number(event.target.value) : null })} className={`${FIELD} tabular-nums`}>
                    <option value="">{t("market.myShop.optional")}</option>
                    {Array.from({ length: MAX_ETA_DAYS }, (_, index) => (
                      <option key={index} value={index + 1}>
                        {index + 1}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </div>
          </li>
        ))}
      </ul>
      {left.length > 0 && values.zones.length < MAX_DELIVERY_ZONES && (
        <label className={`${SECONDARY} relative w-full outline-mark has-focus-visible:outline-2 sm:w-auto`}>
          <PlusIcon size={16} />
          {t("market.myShop.addCity")}
          {/* The browser's own list, opened from the whole button. */}
          <select
            aria-label={t("market.myShop.addCityTitle")}
            value=""
            onChange={(event) => set({ zones: [...values.zones, { cityId: event.target.value, fee: values.zones.at(-1)?.fee ?? "", freeOver: values.zones.at(-1)?.freeOver ?? "", etaDays: null }] })}
            className="absolute inset-0 cursor-pointer opacity-0">
            <option value="" disabled>
              {t("market.myShop.cityPlaceholder")}
            </option>
            {left.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {show && problems.zones && (
        <div className="mt-3">
          <FieldError>{t(problems.zones === "missing" ? "market.myShop.zonesMissing" : "market.myShop.zonesFee")}</FieldError>
        </div>
      )}
    </div>
  );
}

function ReturnsFields({ form: { values, set, problems }, show }: Part) {
  const { t } = useSeller();
  return (
    <div>
      <ul className="list-disc space-y-2.5 ps-5 text-[15px] leading-relaxed text-foreground marker:text-mark">
        <li>{t("market.myShop.returnsPoint1", { days: RETURN_WINDOW_DAYS })}</li>
        <li>{t("market.myShop.returnsPoint2")}</li>
        <li>{t("market.myShop.returnsPoint3")}</li>
      </ul>
      <label className="mt-6 flex items-center gap-3 border-t border-line pt-5 text-[15px] font-medium text-heading">
        <input type="checkbox" checked={values.accepted} onChange={(event) => set({ accepted: event.target.checked })} className="size-5 shrink-0 accent-[var(--mark)]" />
        {t("market.myShop.acceptReturns")}
      </label>
      {show && problems.returnPolicy && (
        <div className="mt-2">
          <FieldError>{t("market.myShop.returnsError")}</FieldError>
        </div>
      )}
    </div>
  );
}

const STEPS = ["shop", "contact", "delivery", "returns"] as const;
const FIELDS: Record<(typeof STEPS)[number], ShopFormField[]> = { shop: ["name", "city", "bio"], contact: ["phone", "whatsapp", "instagram"], delivery: ["zones"], returns: ["returnPolicy"] };

/** Opening a shop, one step at a time over the whole page, as in the app. */
export function ShopForm({ onClose }: { onClose: () => void }) {
  const { t } = useSeller();
  const { saveShop } = useShopData();
  const form = useShopFields(null);
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState<string | null>(null);
  const { tryLeave, question } = useLeave(form.dirty, onClose);
  const step = STEPS[index]!;
  const wrong = FIELDS[step].some((field) => form.problems[field]);
  const show = tried === step;
  const titles = {
    shop: [t("market.myShop.openTitle"), t("market.myShop.openSubtitle")],
    contact: [t("market.myShop.stepContactTitle"), t("market.myShop.stepContactSubtitle")],
    delivery: [t("market.myShop.stepDeliveryTitle"), t("market.myShop.deliveryIntro")],
    returns: [t("market.myShop.sectionReturns"), t("market.myShop.returnsIntro")],
  }[step] as [string, string];
  const go = (to: number) => {
    setIndex(to);
    window.scrollTo(0, 0);
  };
  return (
    <>
      <StepFrame
        step={index + 1}
        total={STEPS.length}
        title={titles[0]}
        subtitle={titles[1]}
        onBack={index > 0 ? () => go(index - 1) : undefined}
        onClose={tryLeave}
        next={index === STEPS.length - 1 ? t("market.myShop.send") : undefined}
        error={show && wrong && t("market.myShop.fixFields")}
        onNext={() => {
          if (wrong) setTried(step);
          else if (index < STEPS.length - 1) go(index + 1);
          // The frame closes by itself: the account now has a shop.
          else if (form.clean) saveShop(form.clean);
        }}>
        <div key={step} className={`${CARD} p-5 sm:p-6`}>
          {step === "shop" ? <IdentityFields form={form} show={show} /> : step === "contact" ? <ContactFields form={form} show={show} /> : step === "delivery" ? <DeliveryFields form={form} show={show} /> : <ReturnsFields form={form} show={show} />}
        </div>
      </StepFrame>
      {question}
    </>
  );
}
