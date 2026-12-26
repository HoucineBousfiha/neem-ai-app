"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useState } from "react";

import { adminFetch, type AdminOrder, type AdminOrdersResponse, type AdminOrderStatus, type AdminOrderTab, formatDay, formatMad, formatWhen } from "@/lib/admin-api";
import { nextStatuses } from "@/neem/shared/marketplace/order-status";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";

import { useAdminChange, useAdminData, useView } from "./data";
import { ORDER_STATUS, plural, RETURN_LABELS } from "./labels";
import { Actions, Block, Button, type Column, Copy, DataTable, Facts, failureText, Field, inputClass, Panel, Pill, ReasonForm, SearchBox, Tabs, Toolbar } from "./ui";

const TABS: { id: AdminOrderTab; label: string }[] = [
  { id: "open", label: "In progress" },
  { id: "delivered", label: "Delivered" },
  { id: "closed", label: "Cancelled and returned" },
  { id: "all", label: "All" },
];

const ACTORS = { buyer: "the buyer", shop: "the shop", admin: "Neem", system: "Neem, automatically" } as const;

// Cancel and decline reasons are codes (shared/marketplace: order-status.ts, seller-orders.ts).
const REASONS: Record<string, string> = {
  timeout: "The shop didn't confirm within 48 hours",
  buyer: "Cancelled by the buyer",
  out_of_stock: "Out of stock",
  unreachable: "The buyer couldn't be reached",
  no_delivery: "The shop doesn't deliver there",
  buyer_declined: "The buyer said no on the phone",
  fake_order: "The shop thinks it was a fake order",
  other: "Other",
};

const COLUMNS: Column<AdminOrder>[] = [
  { key: "number", label: "Order", render: (order) => <span className="whitespace-nowrap font-medium text-heading">{order.number}</span> },
  { key: "placed", label: "Placed", render: (order) => formatDay(order.placedAt), className: "whitespace-nowrap" },
  {
    key: "buyer",
    label: "Buyer",
    render: (order) => (
      <>
        {order.buyer.name}
        <span className="block text-[12.5px] text-foreground-muted">{order.city || "—"}</span>
      </>
    ),
  },
  { key: "shop", label: "Shop", render: (order) => order.shop.name },
  { key: "items", label: "Items", end: true, render: (order) => order.items.reduce((sum, item) => sum + item.quantity, 0) },
  { key: "total", label: "Total", end: true, render: (order) => <span className="whitespace-nowrap font-medium">{formatMad(order.total)}</span> },
  {
    key: "status",
    label: "Status",
    render: (order) => (
      <span className="flex flex-wrap gap-1">
        <Pill tone={ORDER_STATUS[order.status].tone}>{ORDER_STATUS[order.status].label}</Pill>
        {order.return && <Pill tone="bad">{RETURN_LABELS[order.return.status] ?? "Return"}</Pill>}
      </span>
    ),
  },
];

/** Orders (PLAN.md 7.2): find one, see everything about it, correct where it goes, or move it for the shop or the buyer. */
export function OrdersAdmin() {
  const { getToken } = useAuth();
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "open";
  const path = `admin/orders?${new URLSearchParams({ tab, ...(view.q ? { q: view.q } : {}) })}`;
  const { data, error, reload } = useAdminData<AdminOrdersResponse>(path);
  // Older pages, asked for with Show more: they belong to this tab and search only.
  const [older, setOlder] = useState<{ path: string; orders: AdminOrder[]; next: string | null; state: "idle" | "loading" | "error" } | null>(null);
  const more = older?.path === path ? older : null;
  const first = data?.orders ?? null;
  const rows = first && [...first, ...(more?.orders.filter((order) => !first.some((other) => other.id === order.id)) ?? [])];
  const next = more ? more.next : (data?.next ?? null);
  const selected = rows?.find((order) => order.id === view.id) ?? null;

  const loadMore = async () => {
    if (!next || more?.state === "loading") return;
    const before = more?.orders ?? [];
    setOlder({ path, orders: before, next, state: "loading" });
    try {
      const page = await adminFetch<AdminOrdersResponse>(`${path}&before=${encodeURIComponent(next)}`, getToken);
      setOlder({ path, orders: [...before, ...page.orders], next: page.next, state: "idle" });
    } catch {
      setOlder({ path, orders: before, next, state: "error" });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "open" ? null : id, id: null })} />
        <SearchBox placeholder="Order number, phone, buyer or shop" />
      </Toolbar>
      <DataTable label="Orders" columns={COLUMNS} rows={rows} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(order) => view.open(order.id)} empty={view.q ? `No orders match "${view.q}" here. Try All.` : { open: "No orders in progress.", delivered: "No delivered orders yet.", closed: "No cancelled or returned orders.", all: "No orders yet." }[tab]} />
      {next && (
        <div className="flex items-center justify-center gap-3">
          {more?.state === "error" && <span className="text-[13.5px] text-danger">The next orders didn&apos;t load.</span>}
          <Button disabled={more?.state === "loading"} onClick={loadMore}>
            {more?.state === "loading" ? "Loading…" : more?.state === "error" ? "Try again" : "Show older orders"}
          </Button>
        </div>
      )}
      {selected && (
        <OrderPanel
          key={selected.id}
          order={selected}
          path={path}
          onClose={view.close}
          onChanged={(order) => setOlder((now) => (now ? { ...now, orders: now.orders.map((item) => (item.id === order.id ? order : item)) } : now))}
        />
      )}
    </div>
  );
}

const MOVES: Record<AdminOrderStatus, { button: string; ask: string; placeholder: string; danger?: boolean; needsNote?: boolean }> = {
  placed: { button: "", ask: "", placeholder: "" },
  confirmed: { button: "Mark as confirmed", ask: "Confirm it for the shop? The buyer is told.", placeholder: "Optional note for the order's history" },
  shipped: { button: "Mark as sent", ask: "Mark it as sent? The buyer is told.", placeholder: "Optional note for the order's history" },
  delivered: { button: "Mark as delivered", ask: "Mark it as delivered? The buyer is told, and the items leave the shop's stock.", placeholder: "Optional note for the order's history" },
  returned: { button: "Refused at the door", ask: "Did the buyer refuse the parcel? The items go back on sale.", placeholder: "Optional note for the order's history" },
  rejected: { button: "", ask: "", placeholder: "" },
  cancelled: { button: "Cancel the order", ask: "Why cancel it? The buyer and the shop are told it's cancelled, and the items go back on sale.", placeholder: "e.g. The buyer called to cancel", danger: true, needsNote: true },
};

function OrderPanel({ order, path, onClose, onChanged }: { order: AdminOrder; path: string; onClose: () => void; onChanged: (order: AdminOrder) => void }) {
  const change = useAdminChange();
  const [mode, setMode] = useState<"view" | "contact" | AdminOrderStatus>("view");
  const status = ORDER_STATUS[order.status];
  // A return after delivery is decided in Disputes; declining is the shop's word for a cancel.
  const moves = nextStatuses(order.status, "admin").filter((to) => to !== "rejected" && !(order.status === "delivered" && to === "returned"));

  const save = (next: AdminOrder, send: { path: string; body: unknown; done: string }) => {
    setMode("view");
    onChanged(next);
    void change<AdminOrdersResponse>({
      ...send,
      change: { path, to: (data) => ({ ...data, orders: data.orders.map((item) => (item.id === order.id ? next : item)) }) },
      failed: (err) => failureText(err, order.number),
      refresh: ["admin/offers"],
    }).then((ok) => {
      if (!ok) onChanged(order);
    });
  };
  const move = (to: AdminOrderStatus, note: string) =>
    save(
      { ...order, status: to, events: [...order.events, { status: to, actor: "admin", note: note || null, at: new Date().toISOString() }] },
      { path: `admin/orders/${order.id}/move`, body: { to, note }, done: `${order.number}: ${ORDER_STATUS[to].label.toLowerCase()}.` },
    );

  return (
    <Panel
      title={<Copy text={order.number} />}
      subtitle={`${order.shop.name} · placed ${formatWhen(order.placedAt)}`}
      onClose={onClose}
      actions={
        mode === "contact" ? (
          <ContactForm
            order={order}
            onCancel={() => setMode("view")}
            onSave={(contact) => save({ ...order, buyer: { ...order.buyer, name: contact.name, phone: contact.phone }, address: contact.address }, { path: `admin/orders/${order.id}/contact`, body: contact, done: `${order.number}: delivery details saved.` })}
          />
        ) : mode !== "view" ? (
          <ReasonForm label={MOVES[mode].ask} placeholder={MOVES[mode].placeholder} confirm={MOVES[mode].button} danger={MOVES[mode].danger} required={MOVES[mode].needsNote ?? false} max={300} onConfirm={(note) => move(mode, note)} onCancel={() => setMode("view")} />
        ) : moves.length > 0 ? (
          <Actions>
            {moves.filter((to) => !MOVES[to].danger).map((to, index) => (
              <Button key={to} kind={index === 0 ? "primary" : "secondary"} onClick={() => setMode(to)}>
                {MOVES[to].button}
              </Button>
            ))}
            {(order.status === "placed" || order.status === "confirmed") && <Button onClick={() => setMode("contact")}>Edit delivery details</Button>}
            {moves.filter((to) => MOVES[to].danger).map((to) => (
              <Button key={to} kind="danger" onClick={() => setMode(to)}>
                {MOVES[to].button}
              </Button>
            ))}
          </Actions>
        ) : undefined
      }>
      <div className="flex flex-wrap gap-1.5">
        <Pill tone={status.tone}>{status.label}</Pill>
        {order.return && (
          <Link href="/admin/disputes">
            <Pill tone="bad">{RETURN_LABELS[order.return.status] ?? "Return"}</Pill>
          </Link>
        )}
      </div>
      {order.cancelReason && <p className="text-[13.5px] text-foreground">{REASONS[order.cancelReason] ?? order.cancelReason}</p>}
      <Block title="Delivery">
        <Facts
          items={[
            ["Buyer", `${order.buyer.name} (${order.buyer.member ? "Neem account" : "guest"})`],
            [
              "Phone",
              <span key="phone" className="flex flex-wrap items-center gap-x-3">
                <Copy text={formatMoroccanPhone(order.buyer.phone)} />
                <Link className="text-mark hover:underline" href={`/admin/phones?${new URLSearchParams({ tab: "all", q: formatMoroccanPhone(order.buyer.phone) })}`}>
                  Its record
                </Link>
              </span>,
            ],
            ["Address", `${order.address}${order.city ? `, ${order.city}` : ""}`],
            ["Shop", <Link key="shop" className="text-mark hover:underline" href={`/admin/shops?tab=all&q=${encodeURIComponent(order.shop.name)}`}>{order.shop.name}</Link>],
          ]}
        />
      </Block>
      <Block title={plural(order.items.length, "product")}>
        <ul className="flex flex-col divide-y divide-line text-[13.5px]">
          {order.items.map((item, index) => (
            <li key={index} className="flex justify-between gap-4 py-2">
              <span>
                {item.quantity} × {item.brand} {item.name} <span className="text-foreground-muted">· {item.variant}</span>
              </span>
              <span className="shrink-0 tabular-nums">{formatMad(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-4 py-2 text-foreground-muted">
            <span>Delivery</span>
            <span>{order.deliveryFee === 0 ? "Free" : formatMad(order.deliveryFee)}</span>
          </li>
          <li className="flex justify-between gap-4 pt-2 font-semibold text-heading">
            <span>Total, paid in cash</span>
            <span>{formatMad(order.total)}</span>
          </li>
        </ul>
      </Block>
      <Block title="History">
        <ol className="flex flex-col gap-2 text-[13.5px]">
          {order.events.map((event, index) => (
            <li key={index}>
              <span className="font-medium text-heading">{ORDER_STATUS[event.status].label}</span>
              <span className="text-foreground-muted">
                {" "}
                by {ACTORS[event.actor]}, {formatWhen(event.at)}
              </span>
              {event.note && <span className="block text-foreground">{event.note}</span>}
            </li>
          ))}
        </ol>
      </Block>
    </Panel>
  );
}

function ContactForm({ order, onSave, onCancel }: { order: AdminOrder; onSave: (contact: { name: string; phone: string; address: string }) => void; onCancel: () => void }) {
  const [contact, setContact] = useState({ name: order.buyer.name, phone: formatMoroccanPhone(order.buyer.phone), address: order.address });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(contact);
      }}>
      <Field label="Name">
        <input className={inputClass} required minLength={2} maxLength={80} value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })} />
      </Field>
      <Field label="Phone">
        <input className={inputClass} required type="tel" maxLength={20} value={contact.phone} onChange={(event) => setContact({ ...contact, phone: event.target.value })} />
      </Field>
      <Field label="Address">
        <input className={inputClass} required minLength={5} maxLength={300} value={contact.address} onChange={(event) => setContact({ ...contact, address: event.target.value })} />
      </Field>
      <Actions>
        <Button type="submit" kind="primary">
          Save
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </Actions>
    </form>
  );
}
