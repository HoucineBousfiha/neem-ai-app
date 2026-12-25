"use client";

import Link from "next/link";
import { useState } from "react";

import { AdminApiError, type AdminCorrection, type AdminCorrectionsResponse, formatDay, formatWhen } from "@/lib/admin-api";

import { useAdminChange, useAdminData, useView } from "./data";
import { LANGUAGES } from "./labels";
import { Actions, Block, Button, type Column, DataTable, failureText, Panel, Pill, ReasonForm, Thumb } from "./ui";

const PATH = "admin/corrections";
const FIELDS: Record<AdminCorrection["fields"][number], string> = { name: "Name", category: "Category", description: "Description", ingredients: "Ingredients", other: "Something else" };

const COLUMNS: Column<AdminCorrection>[] = [
  {
    key: "product",
    label: "Product",
    render: (correction) => (
      <span className="flex items-center gap-3">
        <Thumb src={correction.product.image} />
        <span>
          <span className="font-medium text-heading">{correction.product.name}</span>
          <span className="block text-[12.5px] text-foreground-muted">{correction.product.brand}</span>
        </span>
      </span>
    ),
  },
  { key: "fields", label: "What", render: (correction) => correction.fields.map((field) => FIELDS[field]).join(", ") },
  { key: "shop", label: "Suggested by", render: (correction) => correction.shop.name },
  { key: "sent", label: "Sent", sort: (correction) => correction.sentAt, render: (correction) => formatDay(correction.sentAt), className: "whitespace-nowrap" },
];

/**
 * Shops' suggested corrections (PLAN.md 7.2: sellers suggest, admins apply): each change next to what
 * the product says now. Apply changes it for every shop; Dismiss needs a note. The shop hears either way.
 */
export function CorrectionsAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminCorrectionsResponse>(PATH);
  const selected = data?.corrections.find((correction) => correction.id === view.id) ?? null;
  return (
    <>
      <DataTable label="Corrections" columns={COLUMNS} rows={data?.corrections ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(correction) => view.open(correction.id)} empty="No suggestions from shops waiting." />
      {selected && <CorrectionPanel key={selected.id} correction={selected} onClose={view.close} />}
    </>
  );
}

function Change({ label, now, proposed, dir }: { label: string; now: string | null; proposed: string; dir?: "auto" | "ltr" }) {
  return (
    <Block title={label}>
      <div className="overflow-hidden rounded-lg border border-line text-[13.5px] leading-relaxed">
        <div className="px-3 py-2 text-foreground-muted">
          <span className="block text-[12px]">Now</span>
          <p dir={dir} className="whitespace-pre-line">
            {now || "Nothing yet"}
          </p>
        </div>
        <div className="bg-highlight/50 px-3 py-2 text-heading">
          <span className="block text-[12px] text-mark">Suggested</span>
          <p dir={dir} className="whitespace-pre-line">
            {proposed}
          </p>
        </div>
      </div>
    </Block>
  );
}

function CorrectionPanel({ correction, onClose }: { correction: AdminCorrection; onClose: () => void }) {
  const change = useAdminChange();
  const [dismissing, setDismissing] = useState(false);
  const { changes, product, shop } = correction;
  const hasChanges = Object.keys(changes).length > 0;
  const label = `${product.brand} ${product.name}`;

  const decide = (body: { action: "apply" } | { action: "dismiss"; note: string }) => {
    onClose();
    void change<AdminCorrectionsResponse>({
      path: `admin/corrections/${correction.id}/resolve`,
      body,
      change: { path: PATH, to: (data) => ({ corrections: data.corrections.filter((item) => item.id !== correction.id) }) },
      done: body.action === "apply" ? `${shop.name}'s correction to ${label} is ${hasChanges ? "applied" : "marked as fixed"}.` : `${shop.name}'s correction was dismissed with your note.`,
      failed: (err) => (err instanceof AdminApiError && err.code === "name_taken" ? `Not applied: ${product.brand} already has a product with that name. If it's the same product, merge them instead.` : failureText(err, `The correction to ${label}`)),
      refresh: ["admin/catalog"],
    });
  };

  return (
    <Panel
      title={label}
      subtitle={`Suggested by ${shop.name}, ${formatWhen(correction.sentAt)}`}
      onClose={onClose}
      actions={
        dismissing ? (
          <ReasonForm label="Why not? The shop sees this note." placeholder="e.g. The brand's site lists the same ingredients as the catalog" confirm="Dismiss" danger onConfirm={(note) => decide({ action: "dismiss", note })} onCancel={() => setDismissing(false)} />
        ) : (
          <Actions>
            <Button kind="primary" onClick={() => decide({ action: "apply" })}>
              {hasChanges ? "Apply" : "Mark as fixed"}
            </Button>
            <Button onClick={() => setDismissing(true)}>Dismiss</Button>
          </Actions>
        )
      }>
      {product.status !== "published" && (
        <div>
          <Pill tone="bad">This product is {product.status}</Pill>
        </div>
      )}
      {changes.name && <Change label="Name" now={changes.name.now} proposed={changes.name.proposed} />}
      {changes.category && <Change label="Category" now={changes.category.now} proposed={changes.category.proposed} />}
      {changes.description && <Change label={`Description in ${LANGUAGES[changes.description.locale] ?? changes.description.locale}`} now={changes.description.now} proposed={changes.description.proposed} dir="auto" />}
      {changes.ingredients && <Change label={`Ingredients (${changes.ingredients.now.length} now, ${changes.ingredients.proposed.length} suggested)`} now={changes.ingredients.now.join(", ")} proposed={changes.ingredients.proposed.join(", ")} dir="ltr" />}
      {correction.note && (
        <Block title="The shop says">
          <p dir="auto" className="whitespace-pre-line text-[14px] leading-relaxed text-foreground">
            {correction.note}
          </p>
        </Block>
      )}
      {!hasChanges && (
        <p className="text-[13.5px] text-foreground-muted">
          Nothing to apply automatically. If the shop is right,{" "}
          <Link className="text-mark hover:underline" href={`/admin/catalog?q=${encodeURIComponent(product.slug)}&id=${product.id}`}>
            fix the product
          </Link>
          , then mark this as fixed: the shop is told its correction is live.
        </p>
      )}
    </Panel>
  );
}
