"use client";

import Link from "next/link";
import { useEffect } from "react";

import { CloseIcon } from "@/components/icons";

import { useMarket } from "./context";

export type Notice = {
  id: string;
  tone: "good" | "bad" | "info";
  title: string;
  body?: string;
  action?: { label: string; href?: string; run?: () => void };
};

const TONES = { good: "var(--neem-alert-success)", bad: "var(--neem-alert-error)", info: "var(--neem-alert-info)" };

/** How the last actions went, above every page (the website's side of the app's alerts). */
export function Notices({ notices, onDone }: { notices: Notice[]; onDone: (id: string) => void }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 md:top-[calc(var(--bar)+12px)]">
      {notices.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} onDone={onDone} />
      ))}
    </div>
  );
}

function NoticeCard({ notice, onDone }: { notice: Notice; onDone: (id: string) => void }) {
  const { web } = useMarket();
  useEffect(() => {
    const timer = setTimeout(() => onDone(notice.id), notice.tone === "bad" ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [notice, onDone]);
  const action = notice.action;
  const actionClass = "shrink-0 rounded-full bg-surface-muted px-3 py-1.5 text-[13.5px] font-semibold text-heading hover:bg-highlight hover:text-mark";
  return (
    <div className="pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-xl border border-line bg-surface py-3 ps-4 pe-2 shadow-[0_12px_32px_rgb(0_0_0/0.16)]">
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: TONES[notice.tone] }} />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold text-heading">{notice.title}</span>
        {notice.body && <span className="mt-0.5 block text-[13.5px] leading-snug text-foreground-muted">{notice.body}</span>}
      </span>
      {action?.href && (
        <Link href={action.href} onClick={() => onDone(notice.id)} className={actionClass}>
          {action.label}
        </Link>
      )}
      {action?.run && (
        <button
          type="button"
          onClick={() => {
            onDone(notice.id);
            action.run?.();
          }}
          className={actionClass}>
          {action.label}
        </button>
      )}
      <button type="button" onClick={() => onDone(notice.id)} aria-label={web("dismiss")} className="flex size-9 shrink-0 items-center justify-center rounded-full text-foreground-muted hover:bg-surface-muted hover:text-heading">
        <CloseIcon size={16} />
      </button>
    </div>
  );
}
