"use client";

import Link from "next/link";
import { useState } from "react";

import { type AdminActivityResponse, type AdminOrdersResponse, type AdminOverview, formatDay, formatMad, formatWhen } from "@/lib/admin-api";

import { useAdminData } from "./data";
import { changeLabel, ORDER_STATUS, plural } from "./labels";
import { LoadFailed, Pill } from "./ui";

const QUEUES: { key: keyof AdminOverview["queues"]; label: string; href: string }[] = [
  { key: "shops", label: "Shops to approve", href: "/admin/shops?tab=pending" },
  { key: "verifications", label: "Badge requests", href: "/admin/badges" },
  { key: "products", label: "Products to review", href: "/admin/products" },
  { key: "corrections", label: "Corrections", href: "/admin/corrections" },
  { key: "scanReports", label: "Scan reports", href: "/admin/scan-reports" },
  { key: "disputes", label: "Disputes", href: "/admin/disputes" },
];

/** The first page: what waits for a decision, how the marketplace is doing, and what just happened. */
export function Overview() {
  const { data, error, reload } = useAdminData<AdminOverview>("admin/overview");
  const orders = useAdminData<AdminOrdersResponse>("admin/orders?tab=all");
  const activity = useAdminData<AdminActivityResponse>("admin/activity");
  if (error) return <LoadFailed what="The overview" onRetry={reload} />;
  const totals = data?.totals;
  const ai = data?.ai;
  return (
    <div className="flex flex-col gap-5">
      {ai?.paused && (
        <p role="status" className="rounded-xl border border-line bg-surface px-4 py-3 text-[13.5px] text-foreground">
          <span className="font-semibold text-heading">New simulations are paused.</span>{" "}
          {ai.paused === "budget"
            ? `The AI reached its budget of $${ai.budget} for today. They open again at midnight, Morocco time, or when the budget is raised.`
            : "They were switched off in the settings and stay off until they are switched on again."}
        </p>
      )}
      <Section title="Waiting for you">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
          {QUEUES.map((queue) => {
            const value = data?.queues[queue.key];
            return (
              <Link key={queue.key} href={queue.href} className="flex flex-col gap-1 bg-surface px-4 py-3.5 -outline-offset-2 hover:bg-surface-muted">
                <span className={`text-[24px] font-semibold leading-tight tabular-nums ${value ? "text-mark" : "text-foreground-muted"}`}>{value ?? <Blank />}</span>
                <span className="text-[13px] text-foreground">{queue.label}</span>
              </Link>
            );
          })}
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <Section title="Orders a day, last 30 days">
          <div className="flex-1 rounded-xl border border-line bg-surface p-4">{data ? <OrdersChart days={data.days} /> : <div className="h-56 animate-pulse rounded-lg bg-surface-muted" />}</div>
        </Section>
        <Section title="Marketplace">
          <dl className="flex flex-1 flex-col divide-y divide-line rounded-xl border border-line bg-surface px-4 text-[13.5px]">
            <Total label="Orders in progress" href="/admin/orders" value={totals?.openOrders} />
            <Total label="Orders, last 7 days" href="/admin/orders?tab=all" value={totals?.ordersLast7Days} />
            <Total label="Delivered, last 30 days" href="/admin/orders?tab=delivered" value={totals && formatMad(totals.deliveredLast30Days)} />
            <Total label="Live shops" href="/admin/shops" value={totals?.liveShops} />
            <Total label="Published products" href="/admin/catalog" value={totals?.publishedProducts} />
            <Total label="Offers on sale" href="/admin/offers" value={totals?.liveOffers} />
            <Total label="Offers out of stock" href="/admin/offers?tab=out" value={totals?.outOfStock} />
            <Total label="Users" note={totals && `${totals.usersLast7Days} new this week`} href="/admin/users" value={totals?.users} />
            <Total label="AI cost today" note={ai && `of $${ai.budget} a day`} value={ai && formatUsd(ai.today)} />
            <Total label="AI cost, last 30 days" value={ai && formatUsd(ai.last30Days)} />
          </dl>
        </Section>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Section title="Latest orders" href="/admin/orders?tab=all">
          <List failed={orders.error} rows={orders.data?.orders.slice(0, 6)} empty="No orders yet.">
            {(order) => (
              <Link key={order.id} href={`/admin/orders?tab=all&id=${order.id}`} className="flex items-center gap-3 px-4 py-2.5 -outline-offset-2 hover:bg-surface-muted">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-heading">{order.number}</span>
                  <span className="block truncate text-[12.5px] text-foreground-muted">
                    {order.shop.name} · {formatDay(order.placedAt)}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-foreground">{formatMad(order.total)}</span>
                <Pill tone={ORDER_STATUS[order.status].tone}>{ORDER_STATUS[order.status].label}</Pill>
              </Link>
            )}
          </List>
        </Section>
        <Section title="Latest changes by admins" href="/admin/activity">
          <List failed={activity.error} rows={activity.data?.activity.slice(0, 6)} empty="No changes yet.">
            {(item) => (
              <div key={item.id} className="px-4 py-2.5">
                <span className="block truncate text-heading">
                  <span className="font-medium">{changeLabel(item.action)}</span>
                  {item.subject.label && `: ${item.subject.label}`}
                </span>
                <span className="block truncate text-[12.5px] text-foreground-muted">
                  {item.admin} · {formatWhen(item.at)}
                </span>
              </div>
            )}
          </List>
        </Section>
      </div>
    </div>
  );
}

const Blank = () => <span className="inline-block h-6 w-10 animate-pulse rounded bg-surface-muted align-middle" />;

function Section({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[14px] font-semibold text-heading">{title}</h2>
        {href && (
          <Link href={href} className="text-[13px] font-medium text-mark hover:underline">
            See all
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Total({ label, note, href, value }: { label: string; note?: string; href?: string; value: number | string | undefined }) {
  return (
    <div className="flex flex-1 items-center justify-between gap-3 py-2">
      <dt>
        {href ? (
          <Link href={href} className="text-foreground hover:text-heading hover:underline">
            {label}
          </Link>
        ) : (
          <span className="text-foreground">{label}</span>
        )}
        {note && <span className="ms-2 text-[12.5px] text-foreground-muted">{note}</span>}
      </dt>
      <dd className="font-semibold tabular-nums text-heading">{value === undefined ? <Blank /> : typeof value === "number" ? value.toLocaleString("en") : value}</dd>
    </div>
  );
}

function List<T>({ rows, failed, empty, children }: { rows: T[] | undefined; failed: boolean; empty: string; children: (row: T) => React.ReactNode }) {
  return (
    <div className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface text-[13.5px]">
      {failed ? (
        <p className="px-4 py-6 text-foreground-muted">This didn&apos;t load. Use Refresh at the top.</p>
      ) : !rows ? (
        Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="px-4 py-3.5">
            <div className="h-7 animate-pulse rounded bg-surface-muted" />
          </div>
        ))
      ) : rows.length === 0 ? (
        <p className="px-4 py-6 text-foreground-muted">{empty}</p>
      ) : (
        rows.map(children)
      )}
    </div>
  );
}

const formatUsd = (amount: number) => amount.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** A round number at or above the busiest day, so the middle line is a whole number too. */
const ceiling = (max: number) => {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((times) => times * step).find((top) => top >= max && top % 2 === 0) ?? 10 * step;
};
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One bar a day, one colour. Hover or the arrow keys read a day; the table is for screen readers. */
function OrdersChart({ days }: { days: AdminOverview["days"] }) {
  const [at, setAt] = useState<number | null>(null);
  const total = days.reduce((sum, day) => sum + day.orders, 0);
  const top = ceiling(Math.max(0, ...days.map((day) => day.orders)));
  const shown = at === null ? null : days[at];
  return (
    <figure className="flex h-full flex-col gap-3">
      <figcaption className="text-[13.5px] text-foreground-muted" aria-hidden>
        <span className="font-semibold tabular-nums text-heading">{plural(shown ? shown.orders : total, "order")}</span> {shown ? `on ${dayLabel(shown.day)}` : "in all"}
      </figcaption>
      <div
        role="img"
        tabIndex={0}
        aria-label={`Orders a day for 30 days, ${plural(total, "order")} in all. The numbers are in the table that follows.`}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          setAt((now) => (now === null ? days.length - 1 : Math.max(0, Math.min(days.length - 1, now + (event.key === "ArrowRight" ? 1 : -1)))));
        }}
        onBlur={() => setAt(null)}
        className="relative min-h-48 flex-1 rounded">
        {[top, top / 2, 0].map((value) => (
          <div key={value} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `calc(24px + (100% - 32px) * ${value / top} - 8px)`, height: 16 }}>
            <span className="w-7 text-end text-[11.5px] tabular-nums text-foreground-muted">{value}</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <div className="absolute bottom-0 end-0 start-9 top-2 flex" onMouseLeave={() => setAt(null)}>
          {days.map((day, index) => (
            <div key={day.day} onMouseEnter={() => setAt(index)} className={`relative flex flex-1 flex-col items-center px-px ${at === index ? "bg-surface-muted" : ""}`}>
              <div className="flex w-full flex-1 items-end justify-center">
                <div className="w-full max-w-4 rounded-t-[4px] bg-mark" style={{ height: `${(day.orders / top) * 100}%`, minHeight: day.orders ? 3 : 0 }} />
              </div>
              <div className="h-6 w-full shrink-0">
                {(days.length - 1 - index) % 7 === 0 && <span className={`absolute bottom-0 whitespace-nowrap text-[11.5px] text-foreground-muted ${index === days.length - 1 ? "end-0" : "start-1/2 -translate-x-1/2"}`}>{dayLabel(day.day)}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* A table ignores the 1px size of `sr-only`: the wrapper is what hides it. */}
      <div className="sr-only">
        <table>
          <caption>Orders a day</caption>
          <tbody>
            {days.map((day) => (
              <tr key={day.day}>
                <th scope="row">{dayLabel(day.day)}</th>
                <td>{day.orders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
