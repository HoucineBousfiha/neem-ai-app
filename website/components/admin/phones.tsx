"use client";

import Link from "next/link";
import { useState } from "react";

import { type AdminPhone, type AdminPhonesResponse, type AdminPhoneTab, formatDay, formatWhen } from "@/lib/admin-api";
import { BLOCK_REASON_MAX } from "@/neem/shared/marketplace/order-safety";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";

import { useAdminChange, useAdminData, useView } from "./data";
import { plural } from "./labels";
import { Actions, Block, Button, type Column, Copy, DataTable, Facts, failureText, Panel, Pill, ReasonForm, SearchBox, Tabs, Toolbar } from "./ui";

const TABS: { id: AdminPhoneTab; label: string }[] = [
  { id: "care", label: "Needs care" },
  { id: "blocked", label: "Blocked" },
  { id: "all", label: "All" },
];
const EMPTY: Record<AdminPhoneTab, string> = {
  care: "No number has a bad record.",
  blocked: "No number is blocked.",
  all: "No orders yet.",
};

const COLUMNS: Column<AdminPhone>[] = [
  { key: "phone", label: "Number", render: (item) => <span className="whitespace-nowrap font-medium text-heading">{formatMoroccanPhone(item.phone)}</span> },
  { key: "names", label: "Names given", render: (item) => <span className="line-clamp-1 max-w-[32ch]">{item.names.join(", ") || "—"}</span> },
  { key: "unreachable", label: "No answer", end: true, sort: (item) => item.recent.unreachable, render: (item) => item.recent.unreachable },
  { key: "fake", label: "Fake", end: true, sort: (item) => item.recent.fake, render: (item) => item.recent.fake },
  { key: "refused", label: "Refused at the door", end: true, sort: (item) => item.recent.refused, render: (item) => item.recent.refused },
  { key: "delivered", label: "Delivered", end: true, sort: (item) => item.recent.delivered, render: (item) => item.recent.delivered },
  { key: "last", label: "Last order", sort: (item) => item.lastOrderAt ?? "", render: (item) => (item.lastOrderAt ? formatDay(item.lastOrderAt) : "—"), className: "whitespace-nowrap" },
  { key: "state", label: "State", render: (item) => <State item={item} /> },
];

function State({ item }: { item: AdminPhone }) {
  if (item.blocked) return <Pill tone="bad">Blocked</Pill>;
  return item.care ? <Pill tone="warn">Needs care</Pill> : <Pill>Can order</Pill>;
}

/**
 * Buyers' numbers with how their orders ended (PLAN.md 7.6, guest-order safety). Shops are warned
 * about the ones that need care; only an admin blocks a number, here, and can undo it.
 */
export function PhonesAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "care";
  const path = `admin/phones?${new URLSearchParams({ tab, ...(view.q ? { q: view.q } : {}) })}`;
  const { data, error, reload } = useAdminData<AdminPhonesResponse>(path);
  const selected = data?.phones.find((item) => item.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "care" ? null : id, id: null })} />
        <SearchBox placeholder="At least 4 digits of the number" />
      </Toolbar>
      <DataTable label="Phone numbers" columns={COLUMNS} rows={data?.phones ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(item) => view.open(item.id)} limit={200} empty={view.q ? `No number here matches "${view.q}".` : EMPTY[tab]} />
      {selected && <PhonePanel key={selected.id} item={selected} tab={tab} path={path} onClose={view.close} />}
    </div>
  );
}

function PhonePanel({ item, tab, path, onClose }: { item: AdminPhone; tab: AdminPhoneTab; path: string; onClose: () => void }) {
  const change = useAdminChange();
  const [asking, setAsking] = useState(false);
  const shown = formatMoroccanPhone(item.phone);
  const { recent } = item;

  const send = (action: "block" | "unblock", reason?: string) => {
    onClose();
    void change<AdminPhonesResponse>({
      path: `admin/phones/${action}`,
      body: { phone: item.phone, ...(reason ? { reason } : {}) },
      change: {
        path,
        // It leaves the tab it was in, except All, where its state changes.
        to: (data) => ({
          phones:
            tab === "all"
              ? data.phones.map((other) => (other.id === item.id ? { ...other, blocked: reason ? { reason, at: new Date().toISOString(), by: "You" } : null } : other))
              : data.phones.filter((other) => other.id !== item.id),
        }),
      },
      done: action === "block" ? `${shown} can't place orders anymore.` : `${shown} can order again.`,
      failed: (err) => failureText(err, shown),
      refresh: ["admin/phones"],
    });
  };

  return (
    <Panel
      title={shown}
      subtitle={item.lastOrderAt ? `Last order ${formatWhen(item.lastOrderAt)}` : "No orders"}
      onClose={onClose}
      actions={
        asking ? (
          <ReasonForm label="Why block this number? The activity log keeps it." placeholder="e.g. Four fake orders in three shops this week" confirm="Block this number" danger max={BLOCK_REASON_MAX} onConfirm={(reason) => send("block", reason)} onCancel={() => setAsking(false)} />
        ) : (
          <Actions>
            {item.blocked ? (
              <Button kind="primary" onClick={() => send("unblock")}>
                Let it order again
              </Button>
            ) : (
              <Button kind="danger" onClick={() => setAsking(true)}>
                Block this number
              </Button>
            )}
          </Actions>
        )
      }>
      <span>
        <State item={item} />
      </span>
      {item.blocked && (
        <Block title="Why it's blocked">
          <p dir="auto" className="text-[14px] leading-relaxed text-foreground">
            {item.blocked.reason}
          </p>
          <p className="text-[12.5px] text-foreground-muted">
            {item.blocked.by}, {formatWhen(item.blocked.at)}
          </p>
        </Block>
      )}
      <Block title="Last 180 days">
        <Facts
          items={[
            ["Orders placed", recent.checkouts],
            ["Delivered", recent.delivered],
            ["No answer", recent.unreachable],
            ["Called fake", recent.fake],
            ["Refused", recent.refused],
            ["Said by", item.shops > 0 ? plural(item.shops, "shop") : "—"],
            ["Names given", item.names.length > 0 ? <span dir="auto">{item.names.join(", ")}</span> : null],
            ["Number", <Copy key="phone" text={shown} />],
            [
              "Orders",
              <Link key="orders" className="text-mark hover:underline" href={`/admin/orders?${new URLSearchParams({ tab: "all", q: shown })}`}>
                See its orders
              </Link>,
            ],
          ]}
        />
      </Block>
      <p className="text-[13.5px] leading-relaxed text-foreground-muted">
        A cart split between several shops counts once. Someone may have typed another person&apos;s number: when only one shop complains, call first. Blocking stops new orders; those under way go on.
      </p>
    </Panel>
  );
}
