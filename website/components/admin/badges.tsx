"use client";

import { useState } from "react";

import { type AdminVerification, type AdminVerificationsResponse, formatWhen } from "@/lib/admin-api";

import { useAdminChange, useAdminData, useView } from "./data";
import { SHOP_STATUS } from "./labels";
import { Actions, Button, type Column, Copy, DataTable, failureText, Panel, Pill, ReasonForm } from "./ui";

const PATH = "admin/verifications";
const DOCUMENTS: Record<AdminVerification["documents"][number]["kind"], string> = {
  ice: "ICE",
  rc: "Trade register (RC)",
  auto_entrepreneur: "Auto-entrepreneur card",
  id: "Owner's ID",
};

const shopStatus = (status: string) => SHOP_STATUS[status] ?? { label: status, tone: "neutral" as const };
const COLUMNS: Column<AdminVerification>[] = [
  { key: "shop", label: "Shop", render: (request) => <span className="font-medium text-heading">{request.shop.name}</span> },
  { key: "documents", label: "Documents", render: (request) => request.documents.map((document) => DOCUMENTS[document.kind]).join(", ") },
  { key: "sent", label: "Sent", sort: (request) => request.submittedAt, render: (request) => formatWhen(request.submittedAt) },
  { key: "status", label: "Shop status", render: (request) => <Pill tone={shopStatus(request.shop.status).tone}>{shopStatus(request.shop.status).label}</Pill> },
];

/** Verified badge requests (PLAN.md 7.2), oldest first: check the documents, give the badge or say what's wrong. */
export function BadgesAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminVerificationsResponse>(PATH);
  const selected = data?.verifications.find((request) => request.id === view.id) ?? null;
  return (
    <>
      <DataTable label="Badge requests" columns={COLUMNS} rows={data?.verifications ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(request) => view.open(request.id)} empty="No badge requests waiting." />
      {selected && <BadgePanel key={selected.id} request={selected} onClose={view.close} />}
    </>
  );
}

function BadgePanel({ request, onClose }: { request: AdminVerification; onClose: () => void }) {
  const change = useAdminChange();
  const [refusing, setRefusing] = useState(false);
  const decide = (decision: "approved" | "rejected", note?: string) => {
    onClose();
    void change<AdminVerificationsResponse>({
      path: `admin/verifications/${request.id}/review`,
      body: { decision, note },
      change: { path: PATH, to: (data) => ({ verifications: data.verifications.filter((item) => item.id !== request.id) }) },
      done: decision === "approved" ? `${request.shop.name} now has the Verified badge.` : `${request.shop.name}'s badge request was sent back.`,
      failed: (err) => failureText(err, `${request.shop.name}'s badge request`),
      refresh: ["admin/shops"],
    });
  };
  return (
    <Panel
      title={request.shop.name}
      subtitle={`Badge request sent ${formatWhen(request.submittedAt)}`}
      onClose={onClose}
      actions={
        refusing ? (
          <ReasonForm
            label="What's wrong? The owner sees this note and can send again."
            placeholder="e.g. The ICE number on the photo isn't readable. Send a sharper photo of the whole document."
            confirm="Refuse"
            danger
            onConfirm={(note) => decide("rejected", note)}
            onCancel={() => setRefusing(false)}
          />
        ) : (
          <Actions>
            <Button kind="primary" onClick={() => decide("approved")}>
              Give the badge
            </Button>
            <Button onClick={() => setRefusing(true)}>Refuse</Button>
          </Actions>
        )
      }>
      <p className="text-[13.5px] leading-relaxed text-foreground-muted">Check that each number matches its document, that it is the shop&apos;s business, and that the ID&apos;s name matches the owner. The links expire after a few minutes: use Refresh to open them again.</p>
      {request.documents.map((document) => (
        <figure key={document.kind} className="flex flex-col gap-2">
          <figcaption className="flex justify-between gap-3 text-[13.5px] font-medium text-heading">
            {DOCUMENTS[document.kind]}
            {document.number && <Copy text={document.number} />}
          </figcaption>
          {/* Private files behind short-lived signed links: opened as they are, not through the site's image loader. */}
          <a href={document.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line bg-surface-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={document.url} alt={DOCUMENTS[document.kind]} className="aspect-[3/2] w-full object-contain" referrerPolicy="no-referrer" />
          </a>
        </figure>
      ))}
    </Panel>
  );
}
