"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { type AdminOrder, type AdminOrdersResponse, type AdminOrderStatus, type AdminOrderTab, adminFetch, formatMad, formatWhen } from "@/lib/admin-api";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";

import { Button, Card, Empty, Fact, ListSkeleton, LoadFailed, PageHeader, Pill, Tabs } from "./ui";

const TABS: { id: AdminOrderTab; label: string }[] = [
  { id: "open", label: "In progress" },
  { id: "delivered", label: "Delivered" },
  { id: "closed", label: "Cancelled and returned" },
  { id: "all", label: "All" },
];
const isTab = (value: string | null): value is AdminOrderTab => TABS.some((tab) => tab.id === value);

const STATUS: Record<AdminOrderStatus, { label: string; tone: "neutral" | "good" | "bad" }> = {
  placed: { label: "Waiting for the shop", tone: "neutral" },
  confirmed: { label: "Confirmed", tone: "neutral" },
  shipped: { label: "On its way", tone: "neutral" },
  delivered: { label: "Delivered", tone: "good" },
  cancelled: { label: "Cancelled", tone: "bad" },
  rejected: { label: "Declined by the shop", tone: "bad" },
  returned: { label: "Returned", tone: "bad" },
};

const ACTORS = { buyer: "buyer", shop: "shop", admin: "Neem", system: "automatic" } as const;

const RETURN_LABELS: Record<string, string> = {
  requested: "Return asked",
  accepted: "Return accepted",
  refused: "Return refused",
  disputed: "Return in dispute",
  resolved_buyer: "Dispute: buyer won",
  resolved_shop: "Dispute: shop won",
  refunded: "Return refunded",
};

// Cancel and decline reasons are codes (shared/marketplace: order-status.ts, seller-orders.ts).
const REASONS: Record<string, string> = {
  timeout: "The shop didn't confirm within 48 hours",
  buyer: "Cancelled by the buyer",
  out_of_stock: "Out of stock",
  unreachable: "The buyer couldn't be reached",
  no_delivery: "The shop doesn't deliver there",
  buyer_declined: "The buyer said no on the phone",
  other: "Other",
};

type Load = { status: "loading" } | { status: "ready"; items: AdminOrder[]; next: string | null; more: "idle" | "loading" | "error" } | { status: "error" };

/**
 * Orders (PLAN.md 7.2), read-only: find an order by its number, the buyer's phone or name, or the
 * shop, to answer a buyer or a shop. The tab and the search are kept in the address.
 */
export function OrdersAdmin() {
  const { getToken } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: AdminOrderTab = isTab(tabParam) ? tabParam : "open";
  const q = params.get("q") ?? "";
  const [draft, setDraft] = useState(q);
  const [orders, setOrders] = useState<Load>({ status: "loading" });

  const query = useCallback((before: string | null) => {
    const search = new URLSearchParams({ tab });
    if (q) search.set("q", q);
    if (before) search.set("before", before);
    return adminFetch<AdminOrdersResponse>(`admin/orders?${search}`, getToken);
  }, [tab, q, getToken]);

  const fetchFirst = useCallback(() => {
    query(null)
      .then((data) => setOrders({ status: "ready", items: data.orders, next: data.next, more: "idle" }))
      .catch(() => setOrders({ status: "error" }));
  }, [query]);

  useEffect(() => {
    fetchFirst();
  }, [fetchFirst]);

  const go = (nextTab: AdminOrderTab, nextQ: string) => {
    if (nextTab === tab && nextQ === q) return;
    setOrders({ status: "loading" });
    const search = new URLSearchParams();
    if (nextTab !== "open") search.set("tab", nextTab);
    if (nextQ) search.set("q", nextQ);
    router.replace(search.size ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const reload = () => {
    setOrders({ status: "loading" });
    fetchFirst();
  };

  const loadMore = () => {
    if (orders.status !== "ready" || !orders.next || orders.more === "loading") return;
    const { next } = orders;
    setOrders({ ...orders, more: "loading" });
    query(next)
      .then((data) => setOrders((current) => (current.status === "ready" ? { status: "ready", items: [...current.items, ...data.orders], next: data.next, more: "idle" } : current)))
      .catch(() => setOrders((current) => (current.status === "ready" ? { ...current, more: "error" } : current)));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Orders" intro="Look up an order to answer a buyer or a shop. Orders are moved by the shop and the buyer; disputes are decided in Disputes." />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs tabs={TABS} current={tab} onChange={(next) => go(next, q)} />
        <form
          role="search"
          className="flex min-w-[260px] flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            go(tab, draft.trim());
          }}>
          <input
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Order number, phone, email, buyer or shop"
            aria-label="Search orders"
            maxLength={80}
            className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground-subtle focus:border-mark"
          />
          <Button type="submit">Search</Button>
        </form>
      </div>
      {orders.status === "loading" ? (
        <ListSkeleton />
      ) : orders.status === "error" ? (
        <LoadFailed what="The orders" onRetry={reload} />
      ) : orders.items.length === 0 ? (
        <Empty text={q ? `No orders match "${q}".` : { open: "No orders in progress.", delivered: "No delivered orders.", closed: "No cancelled or returned orders.", all: "No orders yet." }[tab]} />
      ) : (
        <div className="flex flex-col gap-4">
          {orders.items.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
          {orders.more === "loading" && <ListSkeleton />}
          {orders.more === "error" && <LoadFailed what="The next orders" onRetry={loadMore} />}
          {orders.next && orders.more === "idle" && (
            <div className="flex justify-center">
              <Button onClick={loadMore}>Show more</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: AdminOrder }) {
  const status = STATUS[order.status];
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-[18px] font-semibold text-heading">{order.number}</h2>
            <Pill tone={status.tone}>{status.label}</Pill>
            {order.return && <Pill tone="bad">{RETURN_LABELS[order.return.status] ?? "Return"}</Pill>}
          </div>
          <p className="text-[13px] text-foreground-muted">
            {order.shop.name} · placed {formatWhen(order.placedAt)}
          </p>
        </div>
        <p className="text-[18px] font-semibold text-heading">{formatMad(order.total)}</p>
      </div>

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Fact label="Buyer">
          {order.buyer.name}
          <span className="block text-[12.5px] text-foreground-muted">{order.buyer.member ? "Neem account" : "Guest"}</span>
        </Fact>
        <Fact label="Phone">{formatMoroccanPhone(order.buyer.phone)}</Fact>
        <Fact label="Delivery">
          {order.city || "—"}
          <span className="block text-[12.5px] text-foreground-muted">{order.address}</span>
        </Fact>
      </dl>

      <ul className="flex flex-col gap-1 border-t border-line pt-3">
        {order.items.map((item, index) => (
          <li key={index} className="flex justify-between gap-4 text-[14px] text-foreground">
            <span>
              {item.quantity} × {item.brand} {item.name} <span className="text-foreground-muted">· {item.variant}</span>
            </span>
            <span className="shrink-0">{formatMad(item.unitPrice * item.quantity)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-4 text-[13px] text-foreground-muted">
          <span>Delivery</span>
          <span>{order.deliveryFee === 0 ? "Free" : formatMad(order.deliveryFee)}</span>
        </li>
      </ul>

      {order.cancelReason && (
        <p className="rounded-[14px] bg-surface-muted px-4 py-3 text-[13.5px] text-foreground">
          <span className="font-semibold text-heading">Reason: </span>
          {REASONS[order.cancelReason] ?? order.cancelReason}
        </p>
      )}

      <details>
        <summary className="cursor-pointer text-[13.5px] font-semibold text-heading">Timeline ({order.events.length})</summary>
        <ol className="mt-2 flex flex-col gap-1.5">
          {order.events.map((event, index) => (
            <li key={index} className="text-[13.5px] text-foreground">
              <span className="font-semibold">{STATUS[event.status].label}</span>
              <span className="text-foreground-muted">
                {" "}
                · {ACTORS[event.actor]} · {formatWhen(event.at)}
              </span>
              {event.note && <span>: {event.note}</span>}
            </li>
          ))}
        </ol>
      </details>
    </Card>
  );
}
