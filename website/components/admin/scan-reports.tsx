"use client";

import Link from "next/link";

import { type AdminScanReport, type AdminScanReportsResponse, formatDay, formatWhen } from "@/lib/admin-api";

import { useAdminChange, useAdminData, useView } from "./data";
import { Actions, Block, Button, type Column, DataTable, Facts, failureText, Panel, Thumb } from "./ui";

const PATH = "admin/scan-reports";
const ISSUES: Record<AdminScanReport["issue"], string> = { product: "Wrong product", inaccurate: "Wrong details", offensive: "Offensive", other: "Something else" };
const KINDS: Record<AdminScanReport["kind"], string> = { scan: "Scanned", listing: "Marketplace" };
const nameOf = ({ brand, name }: { brand: string | null; name: string | null }) => [brand, name].filter(Boolean).join(" ") || "No name read";
/** "eye_cream" is "Eye cream". */
const words = (value: string | null) => (value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ") : "Not read");

const COLUMNS: Column<AdminScanReport>[] = [
  {
    key: "product",
    label: "Product",
    render: ({ product }) => (
      <span className="flex items-center gap-3">
        <Thumb src={product.image} />
        <span>
          <span className="font-medium text-heading">{product.name}</span>
          <span className="block text-[12.5px] text-foreground-muted">{product.brand}</span>
        </span>
      </span>
    ),
  },
  { key: "issue", label: "Problem", render: (report) => ISSUES[report.issue] },
  { key: "kind", label: "Kind", render: (report) => KINDS[report.kind] },
  { key: "sent", label: "Sent", sort: (report) => report.sentAt, render: (report) => formatDay(report.sentAt), className: "whitespace-nowrap" },
];

/**
 * Product analyses people reported from the app. A scanned product is held back from other people
 * until it's decided here; a marketplace product stays on sale and is corrected in the catalog.
 */
export function ScanReportsAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminScanReportsResponse>(PATH);
  const selected = data?.reports.find((report) => report.id === view.id) ?? null;
  return (
    <>
      <DataTable label="Scan reports" columns={COLUMNS} rows={data?.reports ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(report) => view.open(report.id)} empty="No reported analyses waiting." />
      {selected && <ReportPanel key={selected.id} report={selected} onClose={view.close} />}
    </>
  );
}

function ReportPanel({ report, onClose }: { report: AdminScanReport; onClose: () => void }) {
  const change = useAdminChange();
  const { product, reading } = report;
  const label = nameOf(product);
  const scanned = report.kind === "scan";

  const decide = (action: "keep" | "stop" | "fixed") => {
    onClose();
    void change<AdminScanReportsResponse>({
      path: `${PATH}/${report.id}/resolve`,
      body: { action },
      // Every report about this product is decided with it.
      change: { path: PATH, to: (data) => ({ reports: data.reports.filter((item) => item.product.id !== product.id) }) },
      done: action === "stop" ? `${label} is no longer shared between people.` : action === "fixed" ? `${label} is marked as fixed.` : scanned ? `${label} is shared again.` : `${label} stays as it is.`,
      failed: (err) => failureText(err, `The report about ${label}`),
    });
  };

  return (
    <Panel
      title={label}
      subtitle={`${KINDS[report.kind]} product, reported ${formatWhen(report.sentAt)}`}
      onClose={onClose}
      actions={
        <Actions>
          <Button kind="primary" onClick={() => decide(scanned ? "keep" : "fixed")}>
            {scanned ? "It's right, share it again" : "Mark as fixed"}
          </Button>
          {scanned ? (
            <Button kind="danger" onClick={() => decide("stop")}>
              Stop sharing
            </Button>
          ) : (
            <Button onClick={() => decide("keep")}>Nothing is wrong</Button>
          )}
        </Actions>
      }>
      <Block title="The problem">
        <p className="text-[14px] font-medium text-heading">{ISSUES[report.issue]}</p>
        {report.note && (
          <p dir="auto" className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-foreground">
            {report.note}
          </p>
        )}
      </Block>
      <Block title="What the person saw">
        <Facts
          items={[
            ["Product", nameOf(reading)],
            ["Type", words(reading.category)],
            ["Ingredients", reading.ingredients.length > 0 ? <span dir="ltr">{reading.ingredients.join(", ")}</span> : "None read"],
            ["Actives", reading.actives.length > 0 ? <span dir="ltr">{reading.actives.join(", ")}</span> : "None read"],
            ["Claims", reading.claims.length > 0 ? <span dir="auto">{reading.claims.join(", ")}</span> : "None read"],
          ]}
        />
      </Block>
      {scanned ? (
        <Block title="The shared version">
          <Facts
            items={[
              ["Product", label],
              ["Type", words(product.category)],
            ]}
          />
          <p className="mt-2 text-[13.5px] text-foreground-muted">It is held back for now: each person gets their own reading of the label. Stop sharing keeps it that way.</p>
        </Block>
      ) : (
        <p className="text-[13.5px] text-foreground-muted">
          The product is still on sale and can still be simulated. If the person is right,{" "}
          <Link className="text-mark hover:underline" href={`/admin/catalog?q=${encodeURIComponent(product.slug ?? product.name)}&id=${product.id}`}>
            fix the product
          </Link>
          , then mark this as fixed.
        </p>
      )}
    </Panel>
  );
}
