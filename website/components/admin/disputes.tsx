"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useId, useState } from "react";

import { adminFetch, adminPost, type AdminDispute, type AdminDisputesResponse, formatMad, formatWhen } from "@/lib/admin-api";

import { Button, Card, Empty, Fact, type Flash, FlashBanner, failureText, ListSkeleton, LoadFailed, PageHeader, Pill, ReasonForm } from "./ui";

type Load = { status: "loading" } | { status: "ready"; items: AdminDispute[] } | { status: "error" };

const REASONS: Record<AdminDispute["reason"], string> = {
  damaged: "It arrived damaged",
  wrong_item: "Wrong product",
  not_as_described: "Not as described",
  changed_mind: "Changed their mind",
  other: "Another reason",
};

/**
 * Disputes (PLAN.md 7.2): returns the shop refused (or didn't answer) that the buyer escalated. The
 * admin decides for the buyer or the shop with a note both see, and may record a warning on the shop
 * when the buyer wins.
 */
export function DisputesAdmin() {
  const { getToken } = useAuth();
  const [state, setState] = useState<Load>({ status: "loading" });
  const [flash, setFlash] = useState<Flash>(null);

  const fetchDisputes = useCallback(() => {
    adminFetch<AdminDisputesResponse>("admin/returns", getToken)
      .then((data) => setState({ status: "ready", items: data.disputes }))
      .catch(() => setState({ status: "error" }));
  }, [getToken]);

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

  const reload = () => {
    setState({ status: "loading" });
    fetchDisputes();
  };

  const decide = (dispute: AdminDispute, winner: "buyer" | "shop", note: string, warn: boolean) => {
    setState((current) => (current.status === "ready" ? { status: "ready", items: current.items.filter((item) => item.id !== dispute.id) } : current));
    setFlash({
      tone: "good",
      text: winner === "buyer" ? `${dispute.number}: decided for the buyer${warn ? ", warning recorded" : ""}. The shop now refunds.` : `${dispute.number}: decided for the shop.`,
      id: Date.now(),
    });
    adminPost(`admin/returns/${dispute.id}/resolve`, getToken, { winner, note, warn }).catch((err: unknown) => {
      setState((current) => (current.status === "ready" ? { status: "ready", items: [dispute, ...current.items] } : current));
      setFlash({ tone: "bad", text: failureText(err, `The decision on ${dispute.number}`), id: Date.now() });
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Disputes" intro="Returns a shop refused or left unanswered, escalated by the buyer. Oldest first." />
      <FlashBanner key={flash?.id} flash={flash} onDone={() => setFlash(null)} />
      {state.status === "loading" ? (
        <ListSkeleton />
      ) : state.status === "error" ? (
        <LoadFailed what="The disputes" onRetry={reload} />
      ) : state.items.length === 0 ? (
        <Empty text="No open disputes." />
      ) : (
        <div className="flex flex-col gap-4">
          {state.items.map((dispute) => (
            <DisputeCard key={dispute.id} dispute={dispute} onDecide={decide} />
          ))}
        </div>
      )}
    </div>
  );
}

function DisputeCard({ dispute, onDecide }: { dispute: AdminDispute; onDecide: (dispute: AdminDispute, winner: "buyer" | "shop", note: string, warn: boolean) => void }) {
  const [winner, setWinner] = useState<"buyer" | "shop" | null>(null);
  const [warn, setWarn] = useState(false);
  const warnId = useId();
  const value = dispute.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-[18px] font-semibold text-heading">{dispute.number}</h2>
            <Pill>{REASONS[dispute.reason]}</Pill>
            {dispute.warnings > 0 && <Pill tone="bad">{dispute.warnings === 1 ? "Shop has 1 warning" : `Shop has ${dispute.warnings} warnings`}</Pill>}
          </div>
          <p className="text-[13px] text-foreground-muted">
            {dispute.shop.name} · escalated {dispute.disputedAt ? formatWhen(dispute.disputedAt) : "—"}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Fact label="Delivered">{dispute.deliveredAt ? formatWhen(dispute.deliveredAt) : "—"}</Fact>
        <Fact label="Return asked">{formatWhen(dispute.requestedAt)}</Fact>
        <Fact label="Value returned">
          {formatMad(value)} <span className="text-foreground-muted">of {formatMad(dispute.total)}</span>
        </Fact>
      </dl>

      <ul className="flex flex-col gap-1.5">
        {dispute.items.map((item, index) => (
          <li key={index} className="flex flex-wrap justify-between gap-2 rounded-[14px] bg-surface-muted px-4 py-2.5 text-[14px]">
            <span className="text-foreground">
              <span className="text-foreground-muted">{item.brand}</span> {item.name}
              {item.variant && <span className="text-foreground-muted"> · {item.variant}</span>}
            </span>
            <span className="text-foreground-muted">
              {item.quantity} × {formatMad(item.unitPrice)}
            </span>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Said who="The buyer" text={dispute.details} empty="No details given." />
        <Said who="The shop" text={dispute.shopNote} empty="The shop didn't answer in time." />
      </div>

      {winner ? (
        <ReasonForm
          label={winner === "buyer" ? "Why the buyer is right. The buyer and the shop both see this note." : "Why the shop is right. The buyer and the shop both see this note."}
          placeholder={winner === "buyer" ? "e.g. The photos show the seal was broken before delivery." : "e.g. The product was opened, and the policy covers unopened products only."}
          confirm={winner === "buyer" ? "Decide for the buyer" : "Decide for the shop"}
          max={300}
          extra={
            winner === "buyer" ? (
              <label htmlFor={warnId} className="flex items-center gap-2.5 text-[13.5px] text-foreground">
                <input id={warnId} type="checkbox" checked={warn} onChange={(event) => setWarn(event.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
                Record a warning on {dispute.shop.name}
              </label>
            ) : undefined
          }
          onConfirm={(note) => onDecide(dispute, winner, note, winner === "buyer" && warn)}
          onCancel={() => {
            setWinner(null);
            setWarn(false);
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button kind="primary" onClick={() => setWinner("buyer")}>
            Buyer is right
          </Button>
          <Button onClick={() => setWinner("shop")}>Shop is right</Button>
        </div>
      )}
    </Card>
  );
}

function Said({ who, text, empty }: { who: string; text: string | null; empty: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[16px] border border-line p-4">
      <span className="text-[11.5px] font-semibold uppercase tracking-[1px] text-foreground-subtle">{who}</span>
      <p className={`text-[14px] leading-relaxed ${text ? "text-foreground" : "italic text-foreground-muted"}`}>{text ?? empty}</p>
    </div>
  );
}
