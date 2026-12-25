"use client";

import Link from "next/link";
import { useState } from "react";

import { type AdminDispute, type AdminDisputesResponse, formatDay, formatMad, formatWhen } from "@/lib/admin-api";

import { useAdminChange, useAdminData, useView } from "./data";
import { plural } from "./labels";
import { Actions, Block, Button, type Column, DataTable, Facts, failureText, Panel, Pill, ReasonForm } from "./ui";

const PATH = "admin/returns";
const REASONS: Record<AdminDispute["reason"], string> = {
  damaged: "It arrived damaged",
  wrong_item: "Wrong product",
  not_as_described: "Not as described",
  changed_mind: "Changed their mind",
  other: "Another reason",
};
const valueOf = (dispute: AdminDispute) => dispute.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

const COLUMNS: Column<AdminDispute>[] = [
  { key: "number", label: "Order", render: (dispute) => <span className="font-medium text-heading">{dispute.number}</span> },
  { key: "reason", label: "Buyer's reason", render: (dispute) => REASONS[dispute.reason] },
  { key: "shop", label: "Shop", render: (dispute) => <>{dispute.shop.name} {dispute.warnings > 0 && <Pill tone="bad">{plural(dispute.warnings, "warning")}</Pill>}</> },
  { key: "value", label: "Value", end: true, sort: valueOf, render: (dispute) => formatMad(valueOf(dispute)) },
  { key: "since", label: "Waiting since", sort: (dispute) => dispute.disputedAt ?? "", render: (dispute) => (dispute.disputedAt ? formatDay(dispute.disputedAt) : "—") },
];

/** Disputes (PLAN.md 7.2): returns a shop refused or left unanswered, escalated by the buyer. Oldest first. */
export function DisputesAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminDisputesResponse>(PATH);
  const selected = data?.disputes.find((dispute) => dispute.id === view.id) ?? null;
  return (
    <>
      <DataTable label="Disputes" columns={COLUMNS} rows={data?.disputes ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(dispute) => view.open(dispute.id)} empty="No open disputes." />
      {selected && <DisputePanel key={selected.id} dispute={selected} onClose={view.close} />}
    </>
  );
}

function DisputePanel({ dispute, onClose }: { dispute: AdminDispute; onClose: () => void }) {
  const change = useAdminChange();
  const [winner, setWinner] = useState<"buyer" | "shop" | null>(null);
  const [warn, setWarn] = useState(false);
  const decide = (side: "buyer" | "shop", note: string) => {
    const warned = side === "buyer" && warn;
    onClose();
    void change<AdminDisputesResponse>({
      path: `admin/returns/${dispute.id}/resolve`,
      body: { winner: side, note, warn: warned },
      change: { path: PATH, to: (data) => ({ disputes: data.disputes.filter((item) => item.id !== dispute.id) }) },
      done: side === "buyer" ? `${dispute.number}: decided for the buyer${warned ? ", warning recorded" : ""}. The shop now refunds.` : `${dispute.number}: decided for the shop.`,
      failed: (err) => failureText(err, `The decision on ${dispute.number}`),
      refresh: ["admin/orders", "admin/shops"],
    });
  };
  return (
    <Panel
      title={dispute.number}
      subtitle={`${dispute.shop.name}${dispute.disputedAt ? ` · escalated ${formatWhen(dispute.disputedAt)}` : ""}`}
      onClose={onClose}
      actions={
        winner ? (
          <ReasonForm
            key={winner}
            label={`Why the ${winner} is right. The buyer and the shop both see this note.`}
            placeholder={winner === "buyer" ? "e.g. The photos show the seal was broken before delivery." : "e.g. The product was opened, and the policy covers unopened products only."}
            confirm={`Decide for the ${winner}`}
            max={300}
            extra={
              winner === "buyer" ? (
                <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-foreground">
                  <input type="checkbox" checked={warn} onChange={(event) => setWarn(event.target.checked)} className="size-4 accent-[var(--brand)]" />
                  Record a warning on {dispute.shop.name}
                </label>
              ) : undefined
            }
            onConfirm={(note) => decide(winner, note)}
            onCancel={() => {
              setWinner(null);
              setWarn(false);
            }}
          />
        ) : (
          <Actions>
            <Button onClick={() => setWinner("buyer")}>Buyer is right</Button>
            <Button onClick={() => setWinner("shop")}>Shop is right</Button>
          </Actions>
        )
      }>
      <Block title={`The buyer: ${REASONS[dispute.reason].toLowerCase()}`}>
        <p dir="auto" className="whitespace-pre-line text-[14px] leading-relaxed text-foreground">
          {dispute.details ?? "No details given."}
        </p>
      </Block>
      <Block title="The shop">
        <p dir="auto" className="whitespace-pre-line text-[14px] leading-relaxed text-foreground">
          {dispute.shopNote ?? "The shop didn't answer in time."}
        </p>
      </Block>
      <Facts
        items={[
          ["Order", <Link key="order" className="text-mark hover:underline" href={`/admin/orders?tab=all&q=${dispute.number}`}>See the order</Link>],
          ["Delivered", dispute.deliveredAt && formatWhen(dispute.deliveredAt)],
          ["Return asked", formatWhen(dispute.requestedAt)],
          ["Value returned", `${formatMad(valueOf(dispute))} of ${formatMad(dispute.total)}`],
          ["Shop's record", dispute.warnings > 0 ? plural(dispute.warnings, "warning") : "No warnings"],
        ]}
      />
      <Block title="Returned">
        <ul className="flex flex-col divide-y divide-line text-[13.5px]">
          {dispute.items.map((item, index) => (
            <li key={index} className="flex justify-between gap-4 py-2">
              <span>
                {item.quantity} × {item.brand} {item.name} {item.variant && <span className="text-foreground-muted">· {item.variant}</span>}
              </span>
              <span className="shrink-0 tabular-nums">{formatMad(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
        </ul>
      </Block>
    </Panel>
  );
}
