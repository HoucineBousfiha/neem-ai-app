"use client";

import Link from "next/link";

import { type AdminActivity, type AdminActivityResponse, formatWhen } from "@/lib/admin-api";

import { useAdminData, useView } from "./data";
import { changeLabel } from "./labels";
import { type Column, Copy, DataTable, Facts, Panel, SearchBox, Toolbar } from "./ui";

/** Where the thing that changed can be found now. Things a decision closed have no page of their own. */
function hrefOf({ subject }: AdminActivity) {
  const search = (label: string) => new URLSearchParams({ tab: "all", q: label }).toString();
  if (subject.type === "order") return `/admin/orders?${new URLSearchParams({ tab: "all", q: subject.label ?? "", id: subject.id })}`;
  if (subject.type === "return_request" && subject.label) return `/admin/orders?${search(subject.label)}`;
  if (subject.type === "shop") return `/admin/shops?${new URLSearchParams({ q: subject.label ?? "", id: subject.id })}`;
  if (subject.type === "shop_verification" && subject.label) return `/admin/shops?${search(subject.label)}`;
  if (subject.type === "blocked_phone" && subject.label) return `/admin/phones?${search(subject.label)}`;
  if (subject.type === "brand") return `/admin/brands?id=${subject.id}`;
  if (subject.type === "category") return `/admin/categories?id=${subject.id}`;
  if (subject.type === "city") return `/admin/cities?id=${subject.id}`;
  return null;
}

const COLUMNS: Column<AdminActivity>[] = [
  { key: "what", label: "Change", render: (item) => <span className="font-medium text-heading">{changeLabel(item.action)}</span> },
  { key: "subject", label: "On", render: (item) => item.subject.label ?? "—" },
  { key: "note", label: "Reason", render: (item) => <span className="line-clamp-1 max-w-[42ch]">{item.note ?? "—"}</span> },
  { key: "admin", label: "By", sort: (item) => item.admin, render: (item) => item.admin },
  { key: "at", label: "When", sort: (item) => item.at, render: (item) => formatWhen(item.at), className: "whitespace-nowrap" },
];

/** What admins changed, newest first: who, when and why. */
export function ActivityAdmin() {
  const view = useView();
  const { data, error, reload } = useAdminData<AdminActivityResponse>("admin/activity");
  const q = view.q.toLowerCase();
  const rows = data?.activity.filter((item) => [changeLabel(item.action), item.subject.label, item.note, item.admin].some((text) => text?.toLowerCase().includes(q))) ?? null;
  const selected = data?.activity.find((item) => item.id === view.id) ?? null;
  const href = selected && hrefOf(selected);
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <SearchBox placeholder="Change, name, reason or admin" />
      </Toolbar>
      <DataTable label="Changes" columns={COLUMNS} rows={rows} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(item) => view.open(item.id)} empty={view.q ? `No change matches "${view.q}".` : "No changes yet."} />
      {data && data.activity.length >= 200 && <p className="px-1 text-[12.5px] text-foreground-muted">The log here goes back 200 changes.</p>}
      {selected && (
        <Panel key={selected.id} title={changeLabel(selected.action)} subtitle={`${selected.admin}, ${formatWhen(selected.at)}`} onClose={view.close}>
          <Facts
            items={[
              [
                "On",
                href ? (
                  <Link className="text-mark hover:underline" href={href}>
                    {selected.subject.label ?? selected.subject.id}
                  </Link>
                ) : (
                  selected.subject.label
                ),
              ],
              ["Reason", selected.note],
              ["Id", <Copy key="id" text={selected.subject.id} />],
            ]}
          />
        </Panel>
      )}
    </div>
  );
}
