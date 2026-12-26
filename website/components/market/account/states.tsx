"use client";

import Link from "next/link";

import { useMarket } from "../context";
import { CARD, PRIMARY } from "../parts";

/** Nothing yet: what will stand here, and the way to fill it. */
export function Nothing({ title, body, to, action }: { title: string; body: string; to?: string; action?: string }) {
  return (
    <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center`}>
      <h2 className="text-[18px] font-semibold text-heading">{title}</h2>
      <p className="mt-2 max-w-[420px] text-[15px] leading-relaxed text-pretty text-foreground-muted">{body}</p>
      {to && action && (
        <Link href={to} className={`${PRIMARY} mt-6`}>
          {action}
        </Link>
      )}
    </div>
  );
}

export function LoadFailed({ title, retry }: { title: string; retry: () => void }) {
  const { web } = useMarket();
  return (
    <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center`}>
      <h2 className="text-[18px] font-semibold text-heading">{title}</h2>
      <p className="mt-2 max-w-[420px] text-[15px] leading-relaxed text-foreground-muted">{web("offline")}</p>
      <button type="button" onClick={retry} className={`${PRIMARY} mt-6`}>
        {web("retry")}
      </button>
    </div>
  );
}

/** Choices in one line that sort a list in place; the chosen one is underlined, as the app's text tabs. */
export function LineTabs<V extends string>({ label, value, tabs, onChange }: { label: string; value: V; tabs: { value: V; label: string; count?: number }[]; onChange: (value: V) => void }) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar -mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      {tabs.map((tab) => {
        const on = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab.value)}
            className={`-mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[14.5px] whitespace-nowrap focus-visible:-outline-offset-2 ${on ? "border-mark font-semibold text-heading" : "border-transparent font-medium text-foreground-muted hover:text-heading"}`}>
            {tab.label}
            {!!tab.count && <span className="text-[13px] font-medium text-foreground-muted">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
