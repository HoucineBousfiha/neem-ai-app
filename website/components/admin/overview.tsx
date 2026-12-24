"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { adminFetch, type AdminOverview } from "@/lib/admin-api";

type State = { status: "loading" } | { status: "ready"; data: AdminOverview } | { status: "error" };

const QUEUES: { key: keyof AdminOverview["queues"]; label: string; hint: string; href?: string }[] = [
  { key: "shops", label: "Shops to approve", hint: "Sent for approval", href: "/admin/shops" },
  { key: "verifications", label: "Verification documents", hint: "For the Verified badge", href: "/admin/shops?tab=badges" },
  { key: "products", label: "New products", hint: "Shared data to review", href: "/admin/products" },
  { key: "corrections", label: "Catalog corrections", hint: "Suggested by shops", href: "/admin/catalog?tab=corrections" },
  { key: "disputes", label: "Open disputes", hint: "Refused returns, escalated", href: "/admin/disputes" },
];

const TOTALS: { key: keyof AdminOverview["totals"]; label: string; href?: string }[] = [
  { key: "liveShops", label: "Approved shops" },
  { key: "publishedProducts", label: "Published products", href: "/admin/catalog" },
  { key: "ordersLast7Days", label: "Orders, last 7 days", href: "/admin/orders?tab=all" },
];

/** The admin dashboard's first page: what waits for an admin, and a few totals. */
export function Overview() {
  const { getToken } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });

  const fetchOverview = useCallback(
    () =>
      adminFetch<AdminOverview>("admin/overview", getToken)
        .then((data) => setState({ status: "ready", data }))
        .catch(() => setState({ status: "error" })),
    [getToken],
  );

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const retry = () => {
    setState({ status: "loading" });
    fetchOverview();
  };

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-[34px] font-medium leading-tight text-heading">Overview</h1>
        <p className="text-[14.5px] text-foreground-muted">What needs a decision, then how the marketplace is doing.</p>
      </header>

      {state.status === "error" ? (
        <div className="glass flex flex-col items-start gap-3 rounded-[22px] p-6">
          <p className="text-[14.5px] text-foreground-muted">The overview didn&apos;t load.</p>
          <button type="button" onClick={retry} className="btn-primary rounded-full px-5 py-2.5 text-[14px] font-semibold">
            Try again
          </button>
        </div>
      ) : (
        <>
          <section aria-labelledby="queues" className="flex flex-col gap-3">
            <h2 id="queues" className="text-[12px] font-semibold uppercase tracking-[1.5px] text-foreground-muted">
              To review
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {QUEUES.map((queue) => (
                <Tile key={queue.key} label={queue.label} hint={queue.hint} href={queue.href} value={state.status === "ready" ? state.data.queues[queue.key] : null} highlight />
              ))}
            </div>
          </section>
          <section aria-labelledby="totals" className="flex flex-col gap-3">
            <h2 id="totals" className="text-[12px] font-semibold uppercase tracking-[1.5px] text-foreground-muted">
              Marketplace
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {TOTALS.map((total) => (
                <Tile key={total.key} label={total.label} href={total.href} value={state.status === "ready" ? state.data.totals[total.key] : null} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Tile({ label, hint, href, value, highlight = false }: { label: string; hint?: string; href?: string; value: number | null; highlight?: boolean }) {
  const waiting = highlight && value !== null && value > 0;
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[14px] font-medium text-heading">{label}</span>
        {waiting && <span className="h-2 w-2 rounded-full bg-mark" aria-hidden="true" />}
      </div>
      {value === null ? (
        <div className="h-10 w-16 animate-pulse rounded-xl bg-surface-muted" aria-hidden="true" />
      ) : (
        <span className="font-display text-[38px] font-medium leading-none text-heading">{value.toLocaleString("en")}</span>
      )}
      {hint && <span className="text-[12.5px] text-foreground-subtle">{hint}</span>}
    </>
  );
  const box = "flex flex-col gap-2 rounded-[22px] border border-line bg-surface p-5";
  return href ? (
    <Link href={href} className={`${box} transition-colors hover:border-mark/40`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
