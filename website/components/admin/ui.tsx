"use client";

import { useEffect, useId, useState } from "react";

// Building blocks shared by the admin sections: headers, tabs, cards, the reason form an action asks
// for, and the banner that tells how a decision went. Decisions are instant (rule 6): the item leaves
// the list at once and the banner says what happened; a failed save puts it back with the error.

export function PageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="font-display text-[34px] font-medium leading-tight text-heading">{title}</h1>
      <p className="text-[14.5px] text-foreground-muted">{intro}</p>
    </header>
  );
}

export function Tabs<T extends string>({ tabs, current, onChange }: { tabs: { id: T; label: string; count?: number }[]; current: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" aria-label="Sections" className="glass-lite flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1">
      {tabs.map((tab) => {
        const active = tab.id === current;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${active ? "bg-surface text-heading shadow-sm" : "text-foreground-muted hover:text-heading"}`}>
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && <span className="rounded-full bg-highlight px-2 py-0.5 text-[11.5px] font-semibold text-heading">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  return <article className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5 md:p-6">{children}</article>;
}

/** A label and its value, in a card's facts grid. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[11.5px] font-semibold uppercase tracking-[1px] text-foreground-subtle">{label}</dt>
      <dd className="break-words text-[14px] text-foreground">{children}</dd>
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "bad" }) {
  const tones = { neutral: "bg-surface-muted text-foreground-muted", good: "bg-highlight text-heading", bad: "bg-danger/10 text-danger" };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Button({ children, onClick, kind = "secondary", type = "button", disabled }: { children: React.ReactNode; onClick?: () => void; kind?: "primary" | "secondary" | "danger"; type?: "button" | "submit"; disabled?: boolean }) {
  const kinds = {
    primary: "btn-primary",
    secondary: "border border-line bg-surface text-heading hover:bg-surface-muted",
    danger: "border border-danger/40 text-danger hover:bg-danger/10",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`rounded-full px-4 py-2 text-[14px] font-semibold transition-[filter,background-color] disabled:cursor-not-allowed disabled:opacity-50 ${kinds[kind]}`}>
      {children}
    </button>
  );
}

/**
 * The note or reason an action needs, asked in place under the card's buttons. `required` keeps the
 * confirm button off until something is written; `extra` adds a field (e.g. a warning checkbox).
 */
export function ReasonForm({
  label,
  placeholder,
  confirm,
  danger,
  required = true,
  max = 500,
  extra,
  onConfirm,
  onCancel,
}: {
  label: string;
  placeholder: string;
  confirm: string;
  danger?: boolean;
  required?: boolean;
  max?: number;
  extra?: React.ReactNode;
  onConfirm: (text: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const ready = !required || text.trim().length > 0;
  return (
    <form
      className="flex flex-col gap-3 rounded-[18px] bg-surface-muted p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onConfirm(text.trim());
      }}>
      <label htmlFor={id} className="text-[13.5px] font-medium text-heading">
        {label}
      </label>
      <textarea
        id={id}
        autoFocus
        value={text}
        maxLength={max}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder}
        rows={3}
        className="resize-y rounded-[14px] border border-line bg-surface px-3.5 py-2.5 text-[14px] text-foreground outline-none placeholder:text-foreground-subtle focus:border-mark"
      />
      {extra}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" kind={danger ? "danger" : "primary"} disabled={!ready}>
          {confirm}
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export type Flash = { tone: "good" | "bad"; text: string; id: number } | null;

/** How the last decision went, at the top of the section; a success fades after a few seconds. */
export function FlashBanner({ flash, onDone }: { flash: Flash; onDone: () => void }) {
  useEffect(() => {
    if (flash?.tone !== "good") return;
    const timer = setTimeout(onDone, 5000);
    return () => clearTimeout(timer);
  }, [flash, onDone]);
  if (!flash) return null;
  return (
    <div
      role={flash.tone === "bad" ? "alert" : "status"}
      className={`flex items-center justify-between gap-4 rounded-[16px] px-4 py-3 text-[14px] font-medium ${flash.tone === "good" ? "bg-highlight text-heading" : "bg-danger/10 text-danger"}`}>
      <span>{flash.text}</span>
      <button type="button" onClick={onDone} aria-label="Dismiss" className="text-[13px] opacity-70 hover:opacity-100">
        Dismiss
      </button>
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-4">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="h-44 animate-pulse rounded-[22px] bg-surface-muted" />
      ))}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-[22px] border border-dashed border-line p-10 text-center text-[14.5px] text-foreground-muted">{text}</div>;
}

export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="glass flex flex-col items-start gap-3 rounded-[22px] p-6">
      <p className="text-[14.5px] text-foreground-muted">{what} didn&apos;t load.</p>
      <Button kind="primary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** A server answer as a sentence for the banner. */
export function failureText(err: unknown, what: string) {
  const code = (err as { code?: string | null }).code;
  if (code === "not_allowed") return `${what}: it changed meanwhile. Reload to see where it is now.`;
  if (code === "forbidden") return `${what}: this account isn't an admin anymore.`;
  return `${what} didn't save. Check your connection and try again.`;
}
