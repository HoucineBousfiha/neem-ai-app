"use client";

import Link from "next/link";
import { useState } from "react";

import { type AdminReview, type AdminReviewsResponse, type AdminReviewTab, formatDay, formatWhen } from "@/lib/admin-api";

import { useAdminChange, useAdminData, useView } from "./data";
import { LANGUAGES } from "./labels";
import { Actions, Block, Button, type Column, DataTable, Facts, failureText, Panel, ReasonForm, SearchBox, Tabs, Toolbar } from "./ui";

const TABS: { id: AdminReviewTab; label: string }[] = [
  { id: "visible", label: "Visible" },
  { id: "hidden", label: "Hidden" },
];

function Stars({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap" role="img" aria-label={`${value} out of 5`}>
      <span className="text-mark">{"★".repeat(value)}</span>
      <span className="text-line">{"★".repeat(5 - value)}</span>
    </span>
  );
}

const COLUMNS: Column<AdminReview>[] = [
  {
    key: "product",
    label: "Product",
    sort: (review) => review.product.name,
    render: (review) => (
      <>
        <span className="font-medium text-heading">{review.product.name}</span>
        <span className="block text-[12.5px] text-foreground-muted">{review.product.brand}</span>
      </>
    ),
  },
  { key: "rating", label: "Product rating", sort: (review) => review.productRating, render: (review) => <Stars value={review.productRating} /> },
  { key: "shopRating", label: "Shop rating", sort: (review) => review.shopRating, render: (review) => <Stars value={review.shopRating} /> },
  { key: "text", label: "Review", render: (review) => <span dir="auto" className="line-clamp-2 max-w-[46ch]">{review.text ?? "Stars only"}</span> },
  { key: "shop", label: "Shop", sort: (review) => review.shop.name, render: (review) => review.shop.name },
  { key: "date", label: "Date", sort: (review) => review.createdAt, render: (review) => formatDay(review.createdAt), className: "whitespace-nowrap" },
];

/** Reviews (PLAN.md 7.2): hide one that insults, shares personal details or isn't about the product. Ratings stop counting it. */
export function ReviewsAdmin() {
  const view = useView();
  const tab = TABS.find((option) => option.id === view.tab)?.id ?? "visible";
  const withText = view.get("text") === "1";
  const path = `admin/reviews?${new URLSearchParams({ tab, ...(withText ? { text: "1" } : {}), ...(view.q ? { q: view.q } : {}) })}`;
  const { data, error, reload } = useAdminData<AdminReviewsResponse>(path);
  const selected = data?.reviews.find((review) => review.id === view.id) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <Toolbar>
        <Tabs tabs={TABS} current={tab} onChange={(id) => view.set({ tab: id === "visible" ? null : id, id: null })} />
        <SearchBox placeholder="Product, shop, order or words" />
        <label className="flex cursor-pointer items-center gap-2 text-[13.5px] text-foreground">
          <input type="checkbox" checked={withText} onChange={(event) => view.set({ text: event.target.checked ? "1" : null, id: null })} className="size-4 accent-[var(--brand)]" />
          With text only
        </label>
      </Toolbar>
      <DataTable label="Reviews" columns={COLUMNS} rows={data?.reviews ?? null} loadFailed={error} onRetry={reload} selected={view.id} onOpen={(review) => view.open(review.id)} empty={view.q ? `No reviews match "${view.q}" here.` : tab === "hidden" ? "No hidden reviews." : "No reviews yet."} />
      {selected && <ReviewPanel key={selected.id} review={selected} path={path} onClose={view.close} />}
    </div>
  );
}

function ReviewPanel({ review, path, onClose }: { review: AdminReview; path: string; onClose: () => void }) {
  const change = useAdminChange();
  const [asking, setAsking] = useState(false);
  const act = (action: "hide" | "show", reason: string) => {
    onClose();
    void change<AdminReviewsResponse>({
      path: `admin/reviews/${review.id}/action`,
      body: { action, reason },
      change: { path, to: (data) => ({ reviews: data.reviews.filter((item) => item.id !== review.id) }) },
      done: action === "hide" ? `${review.reviewer}'s review is hidden. Ratings no longer count it.` : `${review.reviewer}'s review is visible again.`,
      failed: (err) => failureText(err, `${review.reviewer}'s review`),
    });
  };
  return (
    <Panel
      title={`${review.reviewer}'s review`}
      subtitle={`${review.product.brand} ${review.product.name}`}
      onClose={onClose}
      actions={
        asking ? (
          review.status === "visible" ? (
            <ReasonForm label="Why hide it? Kept in the admin record; the buyer isn't told." placeholder="e.g. Shares the delivery person's phone number" confirm="Hide review" danger onConfirm={(reason) => act("hide", reason)} onCancel={() => setAsking(false)} />
          ) : (
            <ReasonForm label="Why show it again?" placeholder="e.g. Hidden by mistake" confirm="Show again" onConfirm={(reason) => act("show", reason)} onCancel={() => setAsking(false)} />
          )
        ) : (
          <Actions>
            <Button kind={review.status === "visible" ? "danger" : "secondary"} onClick={() => setAsking(true)}>
              {review.status === "visible" ? "Hide" : "Show again"}
            </Button>
          </Actions>
        )
      }>
      {review.hiddenReason && <p className="text-[13.5px] text-danger">Hidden because: {review.hiddenReason}</p>}
      <Block title={review.text ? `In ${LANGUAGES[review.locale] ?? review.locale}` : "Review"}>
        <p dir="auto" className="whitespace-pre-line text-[14.5px] leading-relaxed text-foreground">
          {review.text ?? "Stars only, no text."}
        </p>
      </Block>
      <Facts
        items={[
          ["Product", <Stars key="product" value={review.productRating} />],
          ["Shop", <Stars key="shop" value={review.shopRating} />],
          ["Sold by", <Link key="seller" className="text-mark hover:underline" href={`/admin/shops?q=${encodeURIComponent(review.shop.name)}`}>{review.shop.name}</Link>],
          ["Order", <Link key="order" className="text-mark hover:underline" href={`/admin/orders?tab=all&q=${review.orderNumber}`}>{review.orderNumber}</Link>],
          ["Written", formatWhen(review.createdAt)],
        ]}
      />
    </Panel>
  );
}
