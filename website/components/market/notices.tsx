"use client";

import { type AlertKind, alertTime } from "@neem/shared/alert-time";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { CheckIcon, CloseIcon } from "@/components/icons";

export type Notice = {
  id: string;
  /** It worked, it didn't, it needs care, or good to know: as the app's four kinds. */
  tone: "good" | "bad" | "warning" | "info";
  title: string;
  body?: string;
  action?: { label: string; href?: string; run?: () => void };
  /** Until it is closed by hand. What failed with a button always does. */
  stays?: boolean;
};
export type NewNotice = Omit<Notice, "id"> & { id?: string };

const KINDS: Record<Notice["tone"], AlertKind> = { good: "success", bad: "error", warning: "warning", info: "info" };
/** As long as the card takes to fold away (`duration-200` below). */
const FOLD = 200;

/** Closes only by hand: what failed and can be tried again waits for an answer. */
const waits = (notice: Notice) => notice.stays === true || (notice.tone === "bad" && notice.action !== undefined);

/** Three at most: the oldest goes first, and one that waits for an answer goes last. */
function fit(all: Notice[]) {
  if (all.length <= 3) return all;
  const out = all.slice(0, -1).find((notice) => !waits(notice)) ?? all[0];
  return all.filter((notice) => notice !== out);
}

/** The notices showing. The same id replaces the earlier one in its place. */
export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const done = useCallback((id: string) => setNotices((all) => all.filter((notice) => notice.id !== id)), []);
  const notify = useCallback((notice: NewNotice) => {
    const next = { ...notice, id: notice.id ?? crypto.randomUUID() };
    setNotices((all) => (all.some((other) => other.id === next.id) ? all.map((other) => (other.id === next.id ? next : other)) : fit([...all, next])));
  }, []);
  return { notices, notify, done };
}

/**
 * How the last actions went, above every page: the website's side of the app's alerts
 * (`src/components/alerts/alert-host.tsx`), the same card. A popover, so an open dialog doesn't hide it.
 */
export function Notices({ notices, onDone, dismiss }: { notices: Notice[]; onDone: (id: string) => void; dismiss: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box?.showPopover) return;
    const open = box.matches(":popover-open");
    // Shown again over a dialog that opened after it.
    if (open && (notices.length === 0 || document.querySelector("dialog[open]"))) box.hidePopover();
    if (notices.length === 0 || box.matches(":popover-open")) return;
    // Under the header where it is now: lower at the top of a page, with the green bar above it.
    const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    box.style.setProperty("--under", header > 0 ? `${header}px` : "var(--bar)");
    box.showPopover();
  }, [notices]);
  const said = notices.findLast((notice) => notice.tone !== "bad");
  return (
    <>
      {/* Read out from a place that is always there; what failed interrupts from its own card. */}
      <p role="status" className="sr-only">
        {said && `${said.title}. ${said.body ?? ""}`}
      </p>
      <div
        ref={ref}
        popover="manual"
        className="pointer-events-none fixed inset-x-0 top-3 bottom-auto z-[60] m-0 w-full flex-col items-center overflow-visible border-0 bg-transparent px-4 [&:popover-open]:flex md:top-[calc(var(--under,var(--bar))+12px)]">
        {notices.map((notice) => (
          <NoticeCard key={notice.id} notice={notice} onDone={onDone} dismiss={dismiss} />
        ))}
      </div>
    </>
  );
}

function NoticeCard({ notice, onDone, dismiss }: { notice: Notice; onDone: (id: string) => void; dismiss: string }) {
  const { tone, title, body, action } = notice;
  const kind = KINDS[tone];
  // The notice going away, not only that one is: the same id shown again meanwhile stays.
  const [leaving, setLeaving] = useState<Notice | null>(null);
  const going = leaving === notice;
  const [held, setHeld] = useState(false);
  // Nothing leaves while it is pointed at.
  const stays = held || waits(notice);
  useEffect(() => {
    if (going) {
      const timer = setTimeout(() => onDone(notice.id), FOLD);
      return () => clearTimeout(timer);
    }
    if (stays) return;
    const timer = setTimeout(() => setLeaving(notice), alertTime({ kind, text: `${title} ${body ?? ""}`.trim(), action: action !== undefined }));
    return () => clearTimeout(timer);
  }, [notice, going, stays, kind, title, body, action, onDone]);

  const actionClass = "notice-action inline-flex min-h-10 shrink-0 items-center rounded-full border bg-surface px-4 text-[14px] font-semibold text-heading hover:bg-surface-muted";
  const button = action?.href ? (
    <Link href={action.href} onClick={() => setLeaving(notice)} className={actionClass}>
      {action.label}
    </Link>
  ) : action?.run ? (
    <button
      type="button"
      onClick={() => {
        setLeaving(notice);
        action.run?.();
      }}
      className={actionClass}>
      {action.label}
    </button>
  ) : null;

  return (
    <div
      data-kind={kind}
      className={`notice grid w-full max-w-[440px] transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${going ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"}`}>
      <div className={`min-h-0 ${going ? "overflow-hidden" : ""}`}>
        <div
          onPointerEnter={(event) => event.pointerType === "mouse" && setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className={`notice-card mb-2 flex gap-3 rounded-2xl border py-3 ps-3.5 pe-1.5 shadow-[0_12px_32px_rgb(0_0_0/0.16)] ${going ? "" : "pointer-events-auto"} ${body ? "items-start" : "items-center"}`}>
          <span aria-hidden="true" className="notice-badge flex size-8 shrink-0 items-center justify-center rounded-full">
            <Sign kind={kind} />
          </span>
          <div className="min-w-0 flex-1">
            <div role={kind === "error" ? "alert" : undefined} className={`wrap-anywhere ${body ? "pt-1.5" : ""}`}>
              <p className="text-[15px] leading-5 font-semibold text-heading">{title}</p>
              {body && <p className="mt-0.5 text-[14px] leading-5 text-foreground">{body}</p>}
            </div>
            {body && button && <div className="mt-2.5">{button}</div>}
          </div>
          {!body && button}
          <button type="button" onClick={() => setLeaving(notice)} aria-label={dismiss} className={`flex size-10 shrink-0 items-center justify-center rounded-full text-heading hover:bg-surface-muted ${body ? "-mt-1" : ""}`}>
            <CloseIcon size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Each kind has its own sign, so it never rests on the colour alone. */
function Sign({ kind }: { kind: AlertKind }) {
  if (kind === "success") return <CheckIcon size={19} strokeWidth={2.6} />;
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
      {kind === "warning" ? (
        <path strokeWidth={2.2} d="M12 4.2 21 19.5H3zM12 10.2v4M12 16.8v.1" />
      ) : kind === "error" ? (
        <path d="M12 5v8.5M12 18.6v.1" />
      ) : (
        <path d="M12 10.5V19M12 5.4v.1" />
      )}
    </svg>
  );
}
