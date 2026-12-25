"use client";

import { useState } from "react";

import { LockIcon, VerifiedIcon } from "@/components/icons";
import { DialogFrame } from "@/components/market/dialog";
import { FIELD, PRIMARY, SECONDARY } from "@/components/market/parts";
import { ApiError, postInit } from "@/lib/seller/api";
import { type Photo, uploadPhoto } from "@/lib/seller/photos";
import { BUSINESS_DOCUMENTS, type BusinessDocument, cleanDocumentNumber, DOCUMENT_NUMBER_MAX, documentNumberOk, ICE_LENGTH } from "@/neem/shared/marketplace/verification";

import { Field, useLeave } from "./fields";
import { DocumentPhoto } from "./photo-field";
import { sendTwice, useSeller, useShopData } from "./seller-context";

/** The Verified badge: what it takes, where the request stands, and the request itself. */
export function Badge() {
  const { t } = useSeller();
  const { shop } = useShopData();
  const [open, setOpen] = useState(false);
  if (!shop) return null;
  const { state, note } = shop.verification;
  const key = shop.verified || state === "approved" ? "approved" : state === "none" ? "card" : state;
  return (
    <div>
      <h3 className="flex items-center gap-2 text-[16px] font-semibold text-heading">
        {key === "approved" && <VerifiedIcon size={18} className="shrink-0 text-mark" />}
        {t(`market.verify.${key}Title`)}
      </h3>
      <p className="mt-1 text-[14.5px] leading-relaxed text-foreground-muted">{key === "rejected" ? <span dir="auto">{note || t("market.verify.rejectedNoNote")}</span> : t(`market.verify.${key}Body`)}</p>
      {(key === "card" || key === "rejected") && shop.status !== "suspended" && (
        <button type="button" onClick={() => setOpen(true)} className={`${SECONDARY} mt-4`}>
          {t(key === "card" ? "market.verify.start" : "market.verify.sendAgain")}
        </button>
      )}
      {open && <BadgeForm onClose={() => setOpen(false)} />}
    </div>
  );
}

function BadgeForm({ onClose }: { onClose: () => void }) {
  const { t, w, say } = useSeller();
  const { api, shop, setShop } = useShopData();
  const [document, setDocument] = useState<BusinessDocument>("ice");
  const [number, setNumber] = useState("");
  const [paper, setPaper] = useState<Photo | null>(null);
  const [identity, setIdentity] = useState<Photo | null>(null);
  const [tried, setTried] = useState(false);
  const { tryLeave, question } = useLeave(!!(number || paper || identity), onClose);
  const name = t(`market.verify.documents.${document}`);
  const numberOk = documentNumberOk(document, number);

  const send = (documentPhoto: Photo, idPhoto: Photo) => {
    if (!shop) return;
    const run = () => {
      setShop({ ...shop, verification: { state: "pending", note: null, submittedAt: new Date().toISOString() } });
      say({ id: "badge", tone: "good", title: t("alerts.verificationSent"), body: t("alerts.verificationSentBody") });
      // Both go up again on a retry: the server may have taken the first ones already.
      sendTwice(async () => {
        const [documentFileId, idFileId] = await Promise.all([uploadPhoto(api, documentPhoto), uploadPhoto(api, idPhoto)]);
        await api("my-shop/verification", postInit({ document, number: cleanDocumentNumber(number), documentFileId, idFileId }));
      }).catch((err: unknown) => {
        setShop(shop);
        say({ id: "badge", tone: "bad", title: t("alerts.verificationFailed"), body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"), action: { label: t("alerts.retry"), run } });
      });
    };
    run();
    onClose();
  };

  return (
    <>
      <DialogFrame
        open
        wide
        onClose={tryLeave}
        title={w.badge}
        closeLabel={w.close}
        footer={
          <div className="flex items-center justify-between gap-4">
            <p className="flex items-center gap-2 text-[13px] leading-snug text-foreground-muted">
              <LockIcon size={16} className="shrink-0" />
              {t("market.verify.private")}
            </p>
            <button type="submit" form="badge" className={`${PRIMARY} shrink-0`}>
              {t("market.verify.send")}
            </button>
          </div>
        }>
        <form
          id="badge"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setTried(true);
            if (numberOk && paper && identity) send(paper, identity);
          }}
          className="space-y-6">
          <fieldset>
            <legend className="text-[14px] font-medium text-heading">{t("market.verify.documentTitle")}</legend>
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-surface">
              {BUSINESS_DOCUMENTS.map((item) => (
                <li key={item}>
                  <label className="flex items-start gap-3 px-4 py-3">
                    <input type="radio" name="document" checked={item === document} onChange={() => setDocument(item)} className="mt-1 size-4 shrink-0 accent-[var(--mark)]" />
                    <span>
                      <span className="block text-[15px] font-medium text-heading">{t(`market.verify.documents.${item}`)}</span>
                      <span className="block text-[13.5px] text-foreground-muted">{t(`market.verify.documentHints.${item}`)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <Field label={t("market.verify.number", { document: name })} hint={t("market.verify.numberHint")} error={tried && !numberOk && t(document === "ice" ? "market.verify.iceError" : "market.verify.numberError", { count: ICE_LENGTH })}>
            {(ids) => <input {...ids} dir="ltr" value={number} onChange={(event) => setNumber(event.target.value)} maxLength={DOCUMENT_NUMBER_MAX + 10} inputMode={document === "ice" ? "numeric" : undefined} autoComplete="off" className={`${FIELD} text-left tabular-nums`} />}
          </Field>
          <div className="grid gap-6 sm:grid-cols-2">
            <DocumentPhoto label={t("market.verify.documentPhotoTitle", { document: name })} hint={t("market.verify.documentPhotoSubtitle")} photo={paper} onChange={setPaper} invalid={tried && !paper} />
            <DocumentPhoto label={t("market.verify.idPhotoTitle")} hint={t("market.verify.idPhotoSubtitle")} photo={identity} onChange={setIdentity} invalid={tried && !identity} />
          </div>
          {tried && !(paper && identity) && (
            <p role="alert" className="text-[13px] font-medium text-danger">
              {t("market.verify.photoError")}
            </p>
          )}
        </form>
      </DialogFrame>
      {question}
    </>
  );
}
