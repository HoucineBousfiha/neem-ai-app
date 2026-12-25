"use client";

import { useEffect, useId, useRef, useState } from "react";

import { say, useView } from "./data";

// Building blocks of the admin dashboard. Plain on purpose: it is a tool for reading and changing
// data, so surfaces are flat, rows are dense and every section works the same way (a toolbar, a
// table, a panel at the side with the details and the actions).

export type Tone = "neutral" | "good" | "bad" | "warn";

export function Tabs<T extends string>({ tabs, current, onChange }: { tabs: { id: T; label: string; count?: number }[]; current: T; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label="Show" className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-surface-muted p-0.5">
      {tabs.map((tab) => {
        const active = tab.id === current;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.id)}
            className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${active ? "bg-surface text-heading shadow-sm" : "text-foreground-muted hover:text-heading"}`}>
            {tab.label}
            {tab.count ? <span className="text-[12px] tabular-nums text-foreground-muted">{tab.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export const inputClass = "rounded-lg border border-line bg-surface px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground-subtle focus:border-mark";
export const labelClass = "text-[12.5px] font-medium text-foreground-muted";

/** Filters the section as you type; the words stay in the address (?q=). */
export function SearchBox({ placeholder }: { placeholder: string }) {
  const { q, set } = useView();
  const [text, setText] = useState(q);
  // A link that changes the search (the global search, another section) fills the box in.
  const [known, setKnown] = useState(q);
  if (q !== known) {
    setKnown(q);
    if (q !== text.trim()) setText(q);
  }
  useEffect(() => {
    const next = text.trim();
    if (next === q) return;
    const timer = setTimeout(() => set({ q: next || null, id: null }), 250);
    return () => clearTimeout(timer);
  }, [text, q, set]);
  return <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={80} className={`${inputClass} w-full py-1.5 sm:w-72`} />;
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

export type Column<T> = {
  key: string;
  label: string;
  render: (row: T) => React.ReactNode;
  /** Makes the heading sort the rows shown. */
  sort?: (row: T) => string | number;
  end?: boolean;
  className?: string;
};

/**
 * The table every section uses. A row opens its panel; the first cell is the button, so it works from
 * the keyboard too. Shows its outline while loading, and what to do when there is nothing or it failed.
 */
export function DataTable<T extends { id: string }>({
  columns,
  rows,
  loadFailed,
  onRetry,
  empty,
  onOpen,
  selected,
  limit,
  label,
}: {
  label: string;
  columns: Column<T>[];
  rows: T[] | null;
  loadFailed: boolean;
  onRetry: () => void;
  empty: string;
  onOpen: (row: T) => void;
  selected: string | null;
  /** The most the server sends: says so when it's reached. */
  limit?: number;
}) {
  const [order, setOrder] = useState<{ key: string; down: boolean } | null>(null);
  const sort = order && columns.find((column) => column.key === order.key)?.sort;
  const shown =
    rows && sort
      ? [...rows].sort((a, b) => {
          const [x, y] = [sort(a), sort(b)];
          return (typeof x === "string" && typeof y === "string" ? x.localeCompare(y, "en", { numeric: true }) : Number(x) - Number(y)) * (order.down ? -1 : 1);
        })
      : rows;

  if (loadFailed) return <LoadFailed what={label} onRetry={onRetry} />;
  if (shown && shown.length === 0) return <Empty text={empty} />;
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[640px] border-collapse text-[13.5px]" aria-label={label} aria-busy={!shown}>
          <thead>
            <tr className="border-b border-line bg-surface-muted/60">
              {columns.map((column) => (
                <th key={column.key} scope="col" aria-sort={order?.key === column.key ? (order.down ? "descending" : "ascending") : undefined} className={`whitespace-nowrap px-4 py-2.5 text-[12.5px] font-medium text-foreground-muted ${column.end ? "text-end" : "text-start"}`}>
                  {column.sort ? (
                    <button type="button" className="cursor-pointer hover:text-heading" onClick={() => setOrder((now) => (now?.key !== column.key ? { key: column.key, down: Boolean(column.end) } : now.down === Boolean(column.end) ? { key: column.key, down: !now.down } : null))}>
                      {column.label}
                      <span aria-hidden className="inline-block w-3.5 text-center">{order?.key === column.key ? (order.down ? "↓" : "↑") : ""}</span>
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown
              ? shown.map((row) => (
                  <tr key={row.id} onClick={() => onOpen(row)} className={`cursor-pointer border-b border-line last:border-0 ${selected === row.id ? "bg-highlight/60" : "hover:bg-surface-muted/60"}`}>
                    {columns.map((column, index) => (
                      <td key={column.key} className={`px-4 py-2.5 align-middle text-foreground ${column.end ? "text-end tabular-nums" : ""} ${column.className ?? ""}`}>
                        {index === 0 ? (
                          <button type="button" className="block w-full cursor-pointer text-start" onClick={(event) => {
                            event.stopPropagation();
                            onOpen(row);
                          }}>
                            {column.render(row)}
                          </button>
                        ) : (
                          column.render(row)
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              : Array.from({ length: 8 }, (_, index) => (
                  <tr key={index} className="border-b border-line last:border-0">
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3">
                        <div className="h-4 animate-pulse rounded bg-surface-muted" style={{ width: `${45 + ((index * 17 + column.key.length * 11) % 45)}%` }} />
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {shown && (
        <p className="px-1 text-[12.5px] text-foreground-muted">
          {limit && shown.length >= limit ? `The first ${limit}. Search to find others.` : shown.length === 1 ? "1 row" : `${shown.length} rows`}
        </p>
      )}
    </div>
  );
}

/** The row's details and actions, at the side: the table stays in place, and another row can be opened right away. */
export function Panel({ title, subtitle, onClose, children, actions }: { title: React.ReactNode; subtitle?: React.ReactNode; onClose: () => void; children: React.ReactNode; actions?: React.ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // While typing, Escape only leaves the field: what was written stays.
      const field = (event.target as HTMLElement).closest<HTMLElement>("input, textarea, select");
      if (field) field.blur();
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <aside ref={ref} tabIndex={-1} role="dialog" aria-labelledby={id} className="admin-panel fixed inset-y-0 end-0 z-40 flex w-full flex-col border-s border-line bg-surface shadow-2xl outline-none sm:w-[540px]">
      <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 id={id} className="break-words text-[17px] font-semibold text-heading">
            {title}
          </h2>
          {subtitle && <div className="mt-0.5 text-[13px] text-foreground-muted">{subtitle}</div>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-me-1 -mt-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-foreground-muted hover:bg-surface-muted hover:text-heading">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </button>
      </header>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">{children}</div>
      {actions && <footer className="max-h-[60%] overflow-y-auto border-t border-line px-5 py-4">{actions}</footer>}
    </aside>
  );
}

export function Actions({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

export function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[13.5px] font-semibold text-heading">{title}</h3>
      {children}
    </section>
  );
}

/** Facts, one a line: what it is, then its value. */
export function Facts({ items }: { items: [label: string, value: React.ReactNode][] }) {
  return (
    <dl className="flex flex-col divide-y divide-line text-[13.5px]">
      {items.map(([label, value]) => (
        <div key={label} className="flex gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="w-32 shrink-0 text-foreground-muted">{label}</dt>
          <dd className="min-w-0 flex-1 break-words text-foreground">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: Tone }) {
  const tones: Record<Tone, string> = {
    neutral: "bg-surface-muted text-foreground-muted",
    good: "bg-highlight text-heading",
    bad: "bg-danger/10 text-danger",
    warn: "bg-[color:var(--neem-attention)]/15 text-[color:var(--neem-alert-warning)]",
  };
  return <span className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium ${tones[tone]}`}>{children}</span>;
}

/** A small product photo in a row. ImageKit sizes it: opened as it is, not through the site's image loader. */
export function Thumb({ src, size = 36 }: { src: string | null; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-surface-muted" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="size-full object-contain" />}
    </span>
  );
}

export function Button({ children, onClick, kind = "secondary", type = "button", disabled }: { children: React.ReactNode; onClick?: () => void; kind?: "primary" | "secondary" | "danger"; type?: "button" | "submit"; disabled?: boolean }) {
  const kinds = {
    primary: "bg-brand text-on-brand hover:bg-brand-deep",
    secondary: "border border-line bg-surface text-heading hover:bg-surface-muted",
    danger: "border border-danger/40 text-danger hover:bg-danger/10",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`cursor-pointer rounded-lg px-3.5 py-2 text-[13.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${kinds[kind]}`}>
      {children}
    </button>
  );
}

/** Yes or no, or any two or three choices, side by side. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex w-fit gap-0.5 rounded-lg border border-line bg-surface-muted p-0.5">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
          className={`cursor-pointer rounded-md px-3 py-1.5 text-[13px] font-medium ${value === option.id ? "bg-surface text-heading shadow-sm" : "text-foreground-muted hover:text-heading"}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

/**
 * The note or reason an action needs, asked where the buttons were. `required` keeps the confirm
 * button off until something is written; `extra` adds a field (e.g. a warning checkbox).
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
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onConfirm(text.trim());
      }}>
      <label htmlFor={id} className="text-[13.5px] font-medium text-heading">
        {label}
      </label>
      <textarea id={id} autoFocus value={text} maxLength={max} onChange={(event) => setText(event.target.value)} placeholder={placeholder} rows={3} className={`${inputClass} resize-y`} />
      {extra}
      <Actions>
        <Button type="submit" kind={danger ? "danger" : "primary"} disabled={!ready}>
          {confirm}
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </Actions>
    </form>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed border-line px-6 py-14 text-center text-[14px] text-foreground-muted">{text}</div>;
}

export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-5">
      <p className="text-[14px] text-foreground">{what} didn&apos;t load.</p>
      <Button kind="primary" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** Copies a value (a phone, an order number) with one click. */
export function Copy({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      title="Copy"
      onClick={() => {
        navigator.clipboard.writeText(text).then(
          () => say("good", `Copied ${text}`),
          () => say("bad", "Copying isn't allowed in this browser."),
        );
      }}
      className="cursor-pointer text-start underline decoration-line underline-offset-4 hover:decoration-mark">
      {children ?? text}
    </button>
  );
}

/** A server answer as a sentence. */
export function failureText(err: unknown, what: string) {
  const code = (err as { code?: string | null }).code;
  if (code === "not_allowed") return `${what}: it changed meanwhile, so this isn't possible anymore.`;
  if (code === "forbidden") return `${what}: this account isn't an admin anymore.`;
  if (code?.startsWith("invalid_")) return `${what} didn't save: check the ${code.slice("invalid_".length).replaceAll("_", " ").replace("sortOrder", "place in the list")}.`;
  return `${what} didn't save. Check your connection and try again.`;
}
