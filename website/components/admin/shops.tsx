"use client";

import Link from "next/link";
import { useState } from "react";

import { type AdminShop, type AdminShopsResponse, type AdminShopTab, formatDay, formatMad, formatWhen, type ShopActionName } from "@/lib/admin-api";
import { formatMoroccanPhone } from "@/neem/shared/marketplace/phone";

import { useAdminChange, useAdminData, useView } from "./data";
import { plural, SHOP_STATUS, textOf } from "./labels";
import { Actions, Block, Button, type Column, Copy, DataTable, Facts, failureText, Field, inputClass, Panel, Pill, ReasonForm, SearchBox, Tabs, Toolbar } from "./ui";

const TABS: { id: AdminShopTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "To approve" },
  { id: "approved", label: "Live" },
  { id: "suspended", label: "Suspended" },
  { id: "rejected", label: "Sent back" },
  { id: "draft", label: "Not sent yet" },
];

const warningsOf = (shop: AdminShop) => shop.actions.filter((action) => action.kind === "warning").length;
const ratingOf = (shop: AdminShop) => (shop.rating.count > 0 && shop.rating.avgX100 !== null ? (shop.rating.avgX100 / 100).toFixed(1) : null);

const COLUMNS: Column<AdminShop>[] = [
  { key: "name", label: "Shop", sort: (shop) => shop.name, render: (shop) => <span className="font-medium text-heading">{shop.name}</span> },
  { key: "city", label: "City", sort: (shop) => shop.city ?? "", render: (shop) => shop.city ?? "—" },
  { key: "owner", label: "Owner", render: (shop) => shop.owner?.name ?? shop.owner?.email ?? "—" },
  { key: "offers", label: "Offers", end: true, sort: (shop) => shop.liveOffers, render: (shop) => shop.liveOffers },
  { key: "orders", label: "Orders", end: true, sort: (shop) => shop.orders, render: (shop) => shop.orders },
  { key: "rating", label: "Rating", end: true, sort: (shop) => Number(ratingOf(shop) ?? 0), render: (shop) => ratingOf(shop) ?? "—" },
  { key: "sent", label: "Sent", sort: (shop) => shop.submittedAt ?? "", render: (shop) => (shop.submittedAt ? formatDay(shop.submittedAt) : "—"), className: "whitespace-nowrap" },
  { key: "status", label: "Status", render: (shop) => <ShopPills shop={shop} /> },
];

function ShopPills({ shop }: { shop: AdminShop }) {
  const warnings = warningsOf(shop);
  return (
    <span className="flex flex-wrap gap-1">
      <Pill tone={SHOP_STATUS[shop.status].tone}>{SHOP_STATUS[shop.status].label}</Pill>
      {shop.verified && <Pill tone="good">Verified</Pill>}
      {shop.listingsHidden && <Pill tone="bad">Listings hidden</Pill>}
      {warnings > 0 && <Pill tone="bad">{plural(warnings, "warning")}</Pill>}
    </span>
  );
}

/** Shops (PLAN.md 7.2): approve them, correct their details, and act on the ones that break the rules. */
export function ShopsAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "all";
  const path = `admin/shops?${new URLSearchParams({ tab, ...(view.q ? { q: view.q } : {}) })}`;
  const { data, error, reload } = useAdminData<AdminShopsResponse>(path);
  const selected = data?.shops.find((shop) => shop.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "all" ? null : id, id: null })} />
        <SearchBox placeholder="Shop name" />
      </Toolbar>
      <DataTable label="Shops" columns={COLUMNS} rows={data?.shops ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(shop) => view.open(shop.id)} limit={200} empty={view.q ? `No shops match "${view.q}" here.` : tab === "pending" ? "No shops waiting for approval." : "No shops here."} />
      {selected && <ShopPanel key={selected.id} shop={selected} path={path} keeps={tab === "all"} onClose={view.close} />}
    </div>
  );
}

const ACTION_LABELS: Record<AdminShop["actions"][number]["kind"], string> = {
  warning: "Warning",
  listings_hidden: "Listings hidden",
  listings_restored: "Listings shown again",
  suspended: "Suspended",
  reinstated: "Reinstated",
};

const ASK: Record<ShopActionName, { label: string; placeholder: string; confirm: string; danger?: boolean }> = {
  warn: { label: "Why this warning? The shop's record keeps it.", placeholder: "e.g. Sold an opened product as new (order NM-…)", confirm: "Record warning", danger: true },
  hide_listings: { label: "Why hide its listings?", placeholder: "e.g. Prices far from the product's real price", confirm: "Hide listings", danger: true },
  restore_listings: { label: "Why show its listings again?", placeholder: "e.g. Prices fixed", confirm: "Show listings" },
  suspend: { label: "Why suspend this shop? The owner is told it is suspended.", placeholder: "e.g. Three warnings in a month", confirm: "Suspend shop", danger: true },
  reinstate: { label: "Why reinstate it?", placeholder: "e.g. Talked with the owner, issue fixed", confirm: "Reinstate" },
};

const RESULT: Record<ShopActionName, { change: Partial<AdminShop>; kind: AdminShop["actions"][number]["kind"]; done: (name: string) => string }> = {
  warn: { change: {}, kind: "warning", done: (name) => `Warning recorded for ${name}.` },
  hide_listings: { change: { listingsHidden: true }, kind: "listings_hidden", done: (name) => `${name}'s listings are hidden.` },
  restore_listings: { change: { listingsHidden: false }, kind: "listings_restored", done: (name) => `${name}'s listings are visible again.` },
  suspend: { change: { status: "suspended" }, kind: "suspended", done: (name) => `${name} is suspended.` },
  reinstate: { change: { status: "approved" }, kind: "reinstated", done: (name) => `${name} is live again.` },
};

function ShopPanel({ shop, path, keeps, onClose }: { shop: AdminShop; path: string; keeps: boolean; onClose: () => void }) {
  const change = useAdminChange();
  const [mode, setMode] = useState<"view" | "reject" | "edit" | ShopActionName>("view");
  const bio = textOf(shop.bio);

  /** Shows the change at once. A shop whose status changed leaves the tab, except in All. */
  const save = (next: AdminShop, send: { path: string; body: unknown; done: string }) => {
    const leaves = next.status !== shop.status && !keeps;
    setMode("view");
    if (leaves) onClose();
    void change<AdminShopsResponse>({
      ...send,
      change: { path, to: (data) => ({ shops: leaves ? data.shops.filter((item) => item.id !== shop.id) : data.shops.map((item) => (item.id === shop.id ? next : item)) }) },
      failed: (err) => failureText(err, shop.name),
      refresh: ["admin/offers"],
    });
  };
  const review = (decision: "approved" | "rejected", note?: string) =>
    save({ ...shop, status: decision, reviewNote: note ?? null }, { path: `admin/shops/${shop.id}/review`, body: { decision, note }, done: decision === "approved" ? `${shop.name} is approved and live.` : `${shop.name} was sent back with your note.` });
  const act = (action: ShopActionName, reason: string) => {
    const result = RESULT[action];
    save({ ...shop, ...result.change, actions: [{ kind: result.kind, reason, at: new Date().toISOString() }, ...shop.actions] }, { path: `admin/shops/${shop.id}/action`, body: { action, reason }, done: result.done(shop.name) });
  };

  return (
    <Panel
      title={shop.name}
      subtitle={[shop.city ?? "No city", shop.submittedAt ? `sent ${formatWhen(shop.submittedAt)}` : "never sent for approval"].join(" · ")}
      onClose={onClose}
      actions={
        mode === "edit" ? (
          <DetailsForm
            shop={shop}
            onCancel={() => setMode("view")}
            onSave={(details) =>
              save(
                { ...shop, name: details.name.trim(), phone: details.phone, whatsapp: details.whatsapp || details.phone, instagram: details.instagram.replace(/^@/, "") || null },
                { path: `admin/shops/${shop.id}/edit`, body: details, done: `${details.name.trim()}'s details are saved.` },
              )
            }
          />
        ) : mode === "reject" ? (
          <ReasonForm label="What should the owner change? They see this note." placeholder="e.g. Add the cities you deliver to and a WhatsApp number buyers can reach." confirm="Send back" danger onConfirm={(note) => review("rejected", note)} onCancel={() => setMode("view")} />
        ) : mode !== "view" ? (
          <ReasonForm {...ASK[mode]} onConfirm={(reason) => act(mode, reason)} onCancel={() => setMode("view")} />
        ) : (
          <Actions>
            {shop.status === "pending" && (
              <>
                <Button kind="primary" onClick={() => review("approved")}>
                  Approve
                </Button>
                <Button onClick={() => setMode("reject")}>Send back</Button>
              </>
            )}
            {shop.status === "suspended" && (
              <Button kind="primary" onClick={() => setMode("reinstate")}>
                Reinstate
              </Button>
            )}
            <Button onClick={() => setMode("edit")}>Edit details</Button>
            {shop.status === "approved" && <Button onClick={() => setMode(shop.listingsHidden ? "restore_listings" : "hide_listings")}>{shop.listingsHidden ? "Show listings" : "Hide listings"}</Button>}
            {(shop.status === "approved" || shop.status === "suspended") && <Button onClick={() => setMode("warn")}>Record a warning</Button>}
            {shop.status === "approved" && (
              <Button kind="danger" onClick={() => setMode("suspend")}>
                Suspend
              </Button>
            )}
          </Actions>
        )
      }>
      <ShopPills shop={shop} />
      {shop.status === "rejected" && shop.reviewNote && <p className="text-[13.5px] text-foreground">Note sent to the owner: {shop.reviewNote}</p>}
      {bio && (
        <p dir="auto" className="text-[14px] leading-relaxed text-foreground">
          {bio}
        </p>
      )}
      <Facts
        items={[
          ["Owner", shop.owner ? [shop.owner.name, shop.owner.email].filter(Boolean).join(" · ") : null],
          ["Phone", shop.phone && <Copy text={formatMoroccanPhone(shop.phone)} />],
          ["WhatsApp", shop.whatsapp && <Copy text={formatMoroccanPhone(shop.whatsapp)} />],
          [
            "Instagram",
            shop.instagram && (
              <a className="text-mark hover:underline" href={`https://instagram.com/${shop.instagram}`} target="_blank" rel="noreferrer">
                @{shop.instagram}
              </a>
            ),
          ],
          [
            "On sale",
            <Link key="offers" className="text-mark hover:underline" href={`/admin/offers?tab=all&q=${encodeURIComponent(shop.name)}`}>
              {plural(shop.liveOffers, "live offer")}
            </Link>,
          ],
          [
            "Orders",
            <Link key="orders" className="text-mark hover:underline" href={`/admin/orders?tab=all&q=${encodeURIComponent(shop.name)}`}>
              {plural(shop.orders, "order")}
            </Link>,
          ],
          ["Rating", ratingOf(shop) && `${ratingOf(shop)} out of 5, ${plural(shop.rating.count, "review")}`],
        ]}
      />
      {shop.zones.length > 0 && (
        <Block title="Delivers to">
          <Facts items={shop.zones.map((zone) => [zone.city, `${zone.fee === 0 ? "Free" : formatMad(zone.fee)}${zone.freeOver ? `, free from ${formatMad(zone.freeOver)}` : ""}${zone.etaDays !== null ? `, ${plural(zone.etaDays, "day")}` : ""}`])} />
        </Block>
      )}
      {shop.actions.length > 0 && (
        <Block title="Record">
          <ol className="flex flex-col gap-2 text-[13.5px] text-foreground">
            {shop.actions.map((action, index) => (
              <li key={index}>
                <span className="font-medium text-heading">{ACTION_LABELS[action.kind]}</span> <span className="text-foreground-muted">{formatWhen(action.at)}</span>
                <span className="block">{action.reason}</span>
              </li>
            ))}
          </ol>
        </Block>
      )}
    </Panel>
  );
}

type Details = { name: string; phone: string; whatsapp: string; instagram: string };
function DetailsForm({ shop, onSave, onCancel }: { shop: AdminShop; onSave: (details: Details) => void; onCancel: () => void }) {
  const [details, setDetails] = useState<Details>({ name: shop.name, phone: shop.phone ? formatMoroccanPhone(shop.phone) : "", whatsapp: shop.whatsapp ? formatMoroccanPhone(shop.whatsapp) : "", instagram: shop.instagram ?? "" });
  const input = (key: keyof Details, more: React.ComponentProps<"input"> = {}) => <input className={inputClass} value={details[key]} onChange={(event) => setDetails({ ...details, [key]: event.target.value })} {...more} />;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(details);
      }}>
      <Field label="Shop name">{input("name", { required: true, minLength: 2, maxLength: 60 })}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Phone">{input("phone", { required: true, type: "tel", maxLength: 20 })}</Field>
        <Field label="WhatsApp">{input("whatsapp", { type: "tel", maxLength: 20, placeholder: "Same as the phone" })}</Field>
      </div>
      <Field label="Instagram">{input("instagram", { maxLength: 60, placeholder: "Optional" })}</Field>
      <Actions>
        <Button type="submit" kind="primary">
          Save
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </Actions>
    </form>
  );
}
