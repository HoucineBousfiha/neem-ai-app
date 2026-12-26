"use client";

import { useEffect, useId, useState } from "react";

import { CloseIcon } from "@/components/icons";
import { DialogFrame } from "@/components/market/dialog";
import { FIELD, PRIMARY, SECONDARY } from "@/components/market/parts";

import { useSeller } from "./seller-context";

// The seller forms' pieces: a labelled field with its hint or error, a switch, a flow's frame.

export const AREA = `${FIELD} h-auto min-h-[104px] resize-y py-3 leading-relaxed`;

export const DANGER = "inline-flex min-h-11 items-center justify-center rounded-full border border-danger/40 px-5 text-center text-[14.5px] font-semibold text-danger hover:bg-danger/10";

type FieldIds = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };

export function Field({ label, hint, error, className = "", children }: { label: string; hint?: string; error?: string | false; className?: string; children: (ids: FieldIds) => React.ReactNode }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium text-heading">
        {label}
      </label>
      {children({ id, ...(error ? { "aria-invalid": true } : {}), ...(note ? { "aria-describedby": `${id}-note` } : {}) })}
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-[13px] leading-snug ${error ? "font-medium text-danger" : "text-foreground-muted"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-[13px] font-medium text-danger">
      {children}
    </p>
  );
}

/** On or off, at once. */
export function Switch({ checked, onChange, label, hint, hideLabel = false }: { checked: boolean; onChange: (on: boolean) => void; label: string; hint?: string; hideLabel?: boolean }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className={hideLabel ? "sr-only" : "min-w-0"}>
        <span className="block text-[14.5px] font-medium text-heading">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] leading-snug text-foreground-muted">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0 rounded-full outline-mark has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
        <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer absolute inset-0 z-10 opacity-0" />
        <span aria-hidden="true" className="h-7 w-12 rounded-full bg-foreground-subtle/40 transition-colors peer-checked:bg-brand peer-hover:brightness-110" />
        <span aria-hidden="true" className="absolute start-1 top-1 size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5" />
      </span>
    </label>
  );
}

/** An amount, in dirhams as typed. */
export function Amount({ ids, value, onChange, placeholder, unit }: { ids: FieldIds; value: string; onChange: (value: string) => void; placeholder?: string; unit?: string }) {
  return (
    <span className="relative block">
      <input {...ids} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} inputMode="decimal" autoComplete="off" maxLength={9} className={`${FIELD} tabular-nums ${unit ? "pe-14" : ""}`} />
      {unit && <span className="pointer-events-none absolute end-4 top-0 flex h-12 items-center text-[13px] text-foreground-muted">{unit}</span>}
    </span>
  );
}

/**
 * One step of a longer form, over the whole page (no sidebar): where one is, the step, and what's
 * next always in view. Enter goes on.
 */
export function StepFrame({ step, total, title, subtitle, onBack, onClose, onNext, next, quiet = false, wide = false, error, note, children }: {
  step: number;
  total: number;
  title: string;
  subtitle: string;
  onBack?: () => void;
  onClose: () => void;
  /** Left out where the step goes on by itself (picking from a list). */
  onNext?: () => void;
  next?: string;
  /** `next` is a way out rather than the step's main action. */
  quiet?: boolean;
  /** For a list with several columns. */
  wide?: boolean;
  error?: string | false;
  /** Said above the actions when there is no error. */
  note?: string | false;
  children: React.ReactNode;
}) {
  const { t, w } = useSeller();
  const width = wide ? "max-w-[1080px]" : "max-w-[720px]";
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onNext?.();
      }}
      className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas">
        <div className={`mx-auto flex h-16 w-full ${width} items-center gap-4 px-4 sm:px-6`}>
          <span className="text-[14px] font-medium whitespace-nowrap text-foreground-muted">{t("web.step", { step, total })}</span>
          <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-mark transition-[width] duration-300" style={{ width: `${(step / total) * 100}%` }} />
          </span>
          <button type="button" onClick={onClose} aria-label={w.close} title={w.close} className="-me-2 flex size-11 items-center justify-center rounded-full text-foreground-muted hover:bg-surface-muted hover:text-heading">
            <CloseIcon size={20} />
          </button>
        </div>
      </header>
      <div className={`mx-auto w-full ${width} flex-1 px-4 pt-7 pb-10 sm:px-6`}>
        <h1 className="text-[26px] leading-tight font-semibold text-heading sm:text-[30px]">{title}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-foreground-muted">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      {(onNext || onBack) && (
        <footer className="sticky bottom-0 z-20 border-t border-line bg-surface">
          <div className={`mx-auto w-full ${width} px-4 py-3 sm:px-6`}>
            {error && (
              <div className="mb-2 text-center">
                <FieldError>{error}</FieldError>
              </div>
            )}
            {note && !error && <p className="mb-2 text-center text-[13.5px] text-foreground-muted">{note}</p>}
            <div className="flex items-center justify-between gap-3">
              {onBack ? (
                <button type="button" onClick={onBack} className={SECONDARY}>
                  {w.back}
                </button>
              ) : (
                <span />
              )}
              {onNext && (
                <button type="submit" className={quiet ? SECONDARY : `${PRIMARY} min-w-[180px]`}>
                  {next ?? w.next}
                </button>
              )}
            </div>
          </div>
        </footer>
      )}
    </form>
  );
}

/** A yes-or-no question before something is lost (alerts say results, dialogs ask). */
export function Question({ open, title, body, confirm, keep, danger = true, onConfirm, onClose }: { open: boolean; title: string; body?: string; confirm: string; /** The way out's own words, when "Cancel" would be unclear. */ keep?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  const { w } = useSeller();
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      title={title}
      closeLabel={w.close}
      footer={
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            {keep ?? w.cancel}
          </button>
          <button type="button" onClick={onConfirm} className={danger ? DANGER : PRIMARY}>
            {confirm}
          </button>
        </div>
      }>
      {body && <p className="text-[15px] leading-relaxed text-foreground">{body}</p>}
    </DialogFrame>
  );
}

/** Leaving a form with something typed asks first, also when the tab closes. */
export function useLeave(dirty: boolean, leave: () => void) {
  const { t, w } = useSeller();
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const hold = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", hold);
    return () => window.removeEventListener("beforeunload", hold);
  }, [dirty]);
  return {
    tryLeave: () => (dirty ? setAsking(true) : leave()),
    question: <Question open={asking} title={w.leaveTitle} body={w.leaveBody} confirm={t("market.team.leaveConfirm")} onConfirm={leave} onClose={() => setAsking(false)} />,
  };
}
