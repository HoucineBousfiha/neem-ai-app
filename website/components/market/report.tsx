"use client";

import { useAuth } from "@clerk/nextjs";
import { isPublicReport, REPORT_ISSUES, REPORT_NOTE_MAX, type Report, type ReportIssue, type ReportKind, reportReady } from "@neem/marketplace";
import { useState } from "react";

import { FlagIcon } from "@/components/icons";
import { asGuest, marketFetch, twice } from "@/lib/market/api";
import { noteReportedReview } from "@/lib/market/reports-store";
import { accountFetch } from "@/lib/market/resource";

import { useMarket } from "./context";
import { DialogFrame } from "./dialog";
import { CARD, FIELD, PRIMARY } from "./parts";

export type ReportTarget = {
  kind: ReportKind;
  /** The slug of a product or shop, the id of the rest, null for a problem with Neem itself. */
  subject: string | null;
  /** The simulation day on screen. */
  day?: number;
  /** What it is, in a few words, and the reported text itself. */
  label?: string | null;
  content?: string | null;
};

const EMPTY = { issue: null as ReportIssue | null, note: "" };

/**
 * Reports what the person sees, with or without an account (PLAN.md 7.11): what's wrong, and a few
 * words if they want. Sent behind, with the same id each time so a retry is never a second report.
 * Closed by mistake, what was typed is there when it opens again about the same thing.
 */
export function ReportDialog(props: { target: ReportTarget | null; onClose: () => void }) {
  const { t, notify, locale } = useMarket();
  return <ReportForm {...props} t={t} notify={notify} locale={locale} closeLabel={t("quickAdd.close")} />;
}

type Page = Pick<ReturnType<typeof useMarket>, "t" | "notify" | "locale"> & { closeLabel: string };

/** The same form outside the marketplace's pages (a shop's messages), with the words that page has. */
export function ReportForm({ target, onClose, t, notify, locale, closeLabel }: { target: ReportTarget | null; onClose: () => void } & Page) {
  const { isSignedIn } = useAuth();
  const key = target ? `${target.kind}:${target.subject ?? ""}` : null;
  const [draft, setDraft] = useState({ key, ...EMPTY });
  const { issue, note } = draft.key === key ? draft : EMPTY;
  const write = (change: Partial<typeof EMPTY>) => setDraft({ key, issue, note, ...change });
  const general = !target || target.kind === "general";
  const ready = target !== null && reportReady(target.kind, issue, note);

  const deliver = async (report: Report) => {
    const id = `report:${report.id}`;
    notify({ id, tone: "good", title: t("report.sentTitle"), body: t("report.sentBody") });
    const request = { method: "POST", json: report };
    try {
      await twice(() => (isSignedIn ? accountFetch("reports", request) : marketFetch("reports", asGuest, request)));
    } catch {
      notify({ id, tone: "bad", title: t("report.failedTitle"), body: t("report.failedBody"), action: { label: t("alerts.retry"), run: () => void deliver(report) } });
    }
  };
  const send = () => {
    if (!target || !issue || !ready) return;
    void deliver({ id: crypto.randomUUID(), kind: target.kind, subject: target.subject, issue, note: note.trim() || null, day: target.day ?? null, locale, platform: "web", appVersion: null, inSentry: false });
    if (target.kind === "review" && target.subject) noteReportedReview(target.subject);
    setDraft({ key: null, ...EMPTY });
    onClose();
  };

  const choice = (on: boolean) => `flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-4 py-2.5 text-[15px] ${on ? "border-mark bg-highlight font-medium text-heading" : "border-line bg-surface text-foreground hover:border-mark"}`;
  return (
    <DialogFrame
      closeLabel={closeLabel}
      open={target !== null}
      onClose={onClose}
      title={t(general ? "report.title" : `report.titles.${target.kind}`)}
      footer={
        <button type="submit" form="report" disabled={!ready} className={`${PRIMARY} w-full`}>
          {t("report.send")}
        </button>
      }>
      {target && (
        <form
          id="report"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}>
          {!general && (target.label || target.content) && (
            <div className={`${CARD} mb-5 px-4 py-3`}>
              <p className="text-[13px] text-foreground-muted">
                {t(`report.about.${target.kind}`)}
                {target.content && target.label && (
                  <>
                    {" · "}
                    <bdi>{target.label}</bdi>
                  </>
                )}
                {target.day !== undefined && ` · ${t("report.simulationDay", { day: target.day })}`}
              </p>
              <p dir="auto" className={target.content ? "mt-1 line-clamp-3 text-[14.5px] leading-relaxed text-foreground rtl:text-start" : "mt-0.5 text-[16px] font-semibold text-heading"}>
                {target.content ?? target.label}
              </p>
            </div>
          )}
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold text-heading">{t(general ? "report.topic" : "report.whatsWrong")}</legend>
            <div className="space-y-2">
              {REPORT_ISSUES[target.kind].map((option) => (
                <label key={option} className={choice(issue === option)}>
                  <input type="radio" name="issue" checked={issue === option} onChange={() => write({ issue: option })} className="size-[18px] shrink-0 accent-[var(--brand)]" />
                  {t(`report.${general ? "topics" : "issues"}.${option}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-6 block">
            <span className="mb-2 block text-[15px] font-semibold text-heading">{t(general ? "report.whatHappened" : "report.anythingToAdd")}</span>
            <textarea
              value={note}
              onChange={(event) => write({ note: event.target.value })}
              maxLength={REPORT_NOTE_MAX}
              rows={4}
              dir="auto"
              placeholder={t(general ? "report.placeholder" : "report.contentPlaceholder")}
              className={`${FIELD} h-auto py-3 rtl:placeholder:text-right`}
            />
          </label>
          <p className="mt-4 text-[13px] leading-relaxed text-foreground-muted">
            {!general && isPublicReport(target.kind) && `${t("report.notTold")} `}
            {t("report.privacyNoteWeb")}
          </p>
        </form>
      )}
    </DialogFrame>
  );
}

/** The quiet way to report something, where it is shown. */
export function ReportButton({ target, className = "" }: { target: ReportTarget; className?: string }) {
  const { t, report } = useMarket();
  const name = t(target.kind === "general" ? "report.title" : `report.titles.${target.kind}`);
  return (
    <button
      type="button"
      onClick={() => report(target)}
      aria-label={name}
      className={`-mx-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13.5px] text-foreground-muted hover:text-heading hover:underline pointer-fine:min-h-9 ${className}`}>
      <FlagIcon size={14} />
      {t("report.link")}
    </button>
  );
}
