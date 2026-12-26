"use client";

import Link from "next/link";
import { useState } from "react";

import { AdminApiError, type AdminOffer, type AdminOffersResponse, type AdminOfferTab, formatDay, formatMad, formatWhen } from "@/lib/admin-api";
import { wholeDay } from "@/lib/whole-day";
import { fromMad, toMad } from "@/neem/shared/marketplace/money";

import { useAdminChange, useAdminData, useView } from "./data";
import { SHOP_STATUS } from "./labels";
import { Actions, Block, Button, type Column, DataTable, Facts, failureText, inputClass, labelClass, Panel, Pill, ReasonForm, SearchBox, Tabs, Thumb, type Tone, Toolbar } from "./ui";

const TABS: { id: AdminOfferTab; label: string }[] = [
  { id: "live", label: "On sale" },
  { id: "out", label: "Out of stock" },
  { id: "paused", label: "Paused by the shop" },
  { id: "hidden", label: "Hidden by Neem" },
  { id: "all", label: "All" },
];
const STATUS: Record<AdminOffer["status"], { label: string; tone: Tone }> = {
  live: { label: "On sale", tone: "good" },
  paused: { label: "Paused", tone: "neutral" },
  hidden: { label: "Hidden", tone: "bad" },
};

/** What can still be sold: stock less what open orders hold, for the sizes on sale. */
const left = (offer: AdminOffer) => offer.variants.reduce((sum, variant) => sum + (variant.active ? Math.max(0, variant.stock - variant.reserved) : 0), 0);
const lowest = (offer: AdminOffer) => Math.min(...offer.variants.map((variant) => variant.price));

const COLUMNS: Column<AdminOffer>[] = [
  {
    key: "product",
    label: "Product",
    sort: (offer) => offer.product.name,
    render: (offer) => (
      <span className="flex items-center gap-3">
        <Thumb src={offer.product.image} />
        <span>
          <span className="font-medium text-heading">{offer.product.name}</span>
          <span className="block text-[12.5px] text-foreground-muted">{offer.product.brand}</span>
        </span>
      </span>
    ),
  },
  { key: "shop", label: "Shop", sort: (offer) => offer.shop.name, render: (offer) => offer.shop.name },
  { key: "price", label: "Price", end: true, sort: lowest, className: "whitespace-nowrap", render: (offer) => (offer.variants.length === 0 ? "—" : `${offer.variants.length > 1 ? "from " : ""}${formatMad(lowest(offer))}`) },
  { key: "stock", label: "Left to sell", end: true, sort: left, render: (offer) => left(offer) || <Pill tone="warn">None</Pill> },
  { key: "changed", label: "Changed", sort: (offer) => offer.updatedAt, render: (offer) => formatDay(offer.updatedAt), className: "whitespace-nowrap" },
  { key: "status", label: "Status", render: (offer) => <Pill tone={STATUS[offer.status].tone}>{STATUS[offer.status].label}</Pill> },
];

/** Every shop's offers: correct a price or a stock, or take one offer off the marketplace. */
export function OffersAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "live";
  const path = `admin/offers?${new URLSearchParams({ tab, ...(view.q ? { q: view.q } : {}) })}`;
  const { data, error, reload } = useAdminData<AdminOffersResponse>(path);
  const selected = data?.offers.find((offer) => offer.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "live" ? null : id, id: null })} />
        <SearchBox placeholder="Product, brand or shop" />
      </Toolbar>
      <DataTable label="Offers" columns={COLUMNS} rows={data?.offers ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(offer) => view.open(offer.id)} limit={200} empty={view.q ? `No offers match "${view.q}" here.` : "No offers here."} />
      {selected && <OfferPanel key={selected.id} offer={selected} path={path} keeps={tab === "all"} onClose={view.close} />}
    </div>
  );
}

function OfferPanel({ offer, path, keeps, onClose }: { offer: AdminOffer; path: string; keeps: boolean; onClose: () => void }) {
  const change = useAdminChange();
  const [mode, setMode] = useState<"view" | "edit" | "hide" | "show" | "promotion">("view");
  const what = `${offer.product.name} at ${offer.shop.name}`;
  const setVisibility = (action: "hide" | "show", reason: string) => {
    setMode("view");
    if (!keeps) onClose();
    void change<AdminOffersResponse>({
      path: `admin/offers/${offer.id}/action`,
      body: { action, reason },
      change: { path, to: (data) => ({ offers: keeps ? data.offers.map((item) => (item.id === offer.id ? { ...item, status: action === "hide" ? "hidden" : "live" } : item)) : data.offers.filter((item) => item.id !== offer.id) }) },
      done: action === "hide" ? `${what} is hidden from buyers.` : `${what} is back as the shop had it.`,
      failed: (err) => failureText(err, what),
      refresh: ["admin/shops", "admin/catalog"],
    });
  };
  const endPromotion = (reason: string) => {
    setMode("view");
    void change<AdminOffersResponse>({
      path: `admin/offers/${offer.id}/action`,
      body: { action: "promotion_off", reason },
      change: { path, to: (data) => ({ offers: data.offers.map((item) => (item.id === offer.id ? { ...item, promotion: null } : item)) }) },
      done: `${what} is out of its promotion.`,
      failed: (err) => failureText(err, what),
    });
  };
  const save = (lines: { id: string; price: number; stock: number }[]) => {
    setMode("view");
    void change<AdminOffersResponse>({
      path: `admin/offers/${offer.id}/edit`,
      body: { variants: lines },
      change: {
        path,
        to: (data) => ({
          offers: data.offers.map((item) =>
            item.id === offer.id
              ? {
                  ...item,
                  variants: item.variants.map((variant) => {
                    const line = lines.find((other) => other.id === variant.id);
                    return line ? { ...variant, ...line, compareAtPrice: variant.compareAtPrice && variant.compareAtPrice > line.price ? variant.compareAtPrice : null } : variant;
                  }),
                }
              : item,
          ),
        }),
      },
      done: `${what} is saved.`,
      failed: (err) => (err instanceof AdminApiError && err.code === "not_allowed" ? `${what} didn't save: new orders now hold more than that stock. Check it and try again.` : failureText(err, what)),
      refresh: ["admin/catalog"],
    });
  };
  return (
    <Panel
      title={offer.product.name}
      subtitle={`${offer.product.brand} · sold by ${offer.shop.name}`}
      onClose={onClose}
      actions={
        mode === "edit" ? (
          <PricesForm offer={offer} onSave={save} onCancel={() => setMode("view")} />
        ) : mode === "hide" ? (
          <ReasonForm label="Why hide this offer? Buyers stop seeing it, and the shop can't put it back." placeholder="e.g. The price is a typing mistake" confirm="Hide offer" danger onConfirm={(reason) => setVisibility("hide", reason)} onCancel={() => setMode("view")} />
        ) : mode === "show" ? (
          <ReasonForm label="Why show it again?" placeholder="e.g. The shop fixed the price" confirm="Show offer" onConfirm={(reason) => setVisibility("show", reason)} onCancel={() => setMode("view")} />
        ) : mode === "promotion" ? (
          <ReasonForm label="Why take it out of the promotion? Its usual price is back at once." placeholder="e.g. The shop asked for it" confirm="Take out of the promotion" danger onConfirm={endPromotion} onCancel={() => setMode("view")} />
        ) : (
          <Actions>
            {offer.variants.length > 0 && (
              <Button kind="primary" onClick={() => setMode("edit")}>
                Edit prices and stock
              </Button>
            )}
            {offer.promotion && <Button onClick={() => setMode("promotion")}>Take out of the promotion</Button>}
            {offer.status === "hidden" ? (
              <Button onClick={() => setMode("show")}>Show again</Button>
            ) : (
              <Button kind="danger" onClick={() => setMode("hide")}>
                Hide
              </Button>
            )}
          </Actions>
        )
      }>
      <Thumb src={offer.product.image} size={132} />
      <Facts
        items={[
          ["Status", <Pill key="status" tone={STATUS[offer.status].tone}>{STATUS[offer.status].label}</Pill>],
          [
            "Shop",
            <span key="shop">
              <Link className="text-mark hover:underline" href={`/admin/shops?q=${encodeURIComponent(offer.shop.name)}`}>
                {offer.shop.name}
              </Link>
              {offer.shop.status !== "approved" && ` (${(SHOP_STATUS[offer.shop.status]?.label ?? offer.shop.status).toLowerCase()})`}
            </span>,
          ],
          [
            "Product",
            <Link key="product" className="text-mark hover:underline" href={`/admin/catalog?${new URLSearchParams({ ...(offer.product.status === "hidden" ? { tab: "hidden" } : {}), q: offer.product.slug })}`}>
              See it in the catalog
            </Link>,
          ],
          ...(offer.promotion ? [["Promotion", `${offer.promotion.percent}% off, ${wholeDay(offer.promotion.from, "en")} to ${wholeDay(offer.promotion.to, "en")}${offer.promotion.running ? "" : " (planned)"}`] as [string, string]] : []),
          ["Changed", formatWhen(offer.updatedAt)],
        ]}
      />
      <Block title="Sizes">
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-[12.5px] text-foreground-muted">
              <th className="py-2 text-start font-medium">Size</th>
              <th className="py-2 text-end font-medium">Price</th>
              <th className="py-2 text-end font-medium">In stock</th>
              <th className="py-2 text-end font-medium">In open orders</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {offer.variants.map((variant) => (
              <tr key={variant.id} className={variant.active ? "" : "text-foreground-muted"}>
                <td className="py-2">
                  {variant.label}
                  {!variant.active && " (off)"}
                </td>
                <td className="py-2 text-end">
                  {formatMad(variant.price)}
                  {variant.compareAtPrice && <s className="block text-[12.5px] text-foreground-muted">{formatMad(variant.compareAtPrice)}</s>}
                </td>
                <td className="py-2 text-end">{variant.stock}</td>
                <td className="py-2 text-end">{variant.reserved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>
    </Panel>
  );
}

function PricesForm({ offer, onSave, onCancel }: { offer: AdminOffer; onSave: (lines: { id: string; price: number; stock: number }[]) => void; onCancel: () => void }) {
  const [lines, setLines] = useState(() => offer.variants.map((variant) => ({ id: variant.id, label: variant.label, reserved: variant.reserved, price: String(toMad(variant.price)), stock: String(variant.stock) })));
  const set = (id: string, change: { price?: string; stock?: string }) => setLines((now) => now.map((line) => (line.id === id ? { ...line, ...change } : line)));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(lines.map((line) => ({ id: line.id, price: fromMad(Number(line.price)), stock: Number(line.stock) })));
      }}>
      <div className="grid grid-cols-[1fr_7.5rem_6rem] items-center gap-x-3 gap-y-2">
        <span className={labelClass}>Size</span>
        <span className={labelClass}>Price in MAD</span>
        <span className={labelClass}>In stock</span>
        {lines.map((line) => (
          <div key={line.id} className="contents">
            <span className="min-w-0 truncate text-[13.5px] text-heading">{line.label}</span>
            <input aria-label={`Price of ${line.label} in MAD`} className={`${inputClass} w-full`} type="number" required min={0.01} step={0.01} value={line.price} onChange={(event) => set(line.id, { price: event.target.value })} />
            <input aria-label={`Stock of ${line.label}`} className={`${inputClass} w-full`} type="number" required min={line.reserved} step={1} value={line.stock} onChange={(event) => set(line.id, { stock: event.target.value })} />
          </div>
        ))}
      </div>
      {lines.some((line) => line.reserved > 0) && <p className="text-[12.5px] text-foreground-muted">Stock can&apos;t go under what open orders hold.</p>}
      <Actions>
        <Button type="submit" kind="primary">
          Save
        </Button>
        <Button onClick={onCancel}>Cancel</Button>
      </Actions>
    </form>
  );
}
