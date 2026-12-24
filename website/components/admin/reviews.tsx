"use client";

import { useAuth } from "@clerk/nextjs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { type AdminReview, type AdminReviewsResponse, type AdminReviewTab, adminFetch, adminPost, formatWhen } from "@/lib/admin-api";

import { Button, Card, Empty, type Flash, FlashBanner, failureText, ListSkeleton, LoadFailed, PageHeader, Pill, ReasonForm, Tabs } from "./ui";

const TABS: { id: AdminReviewTab; label: string }[] = [
  { id: "visible", label: "Visible" },
  { id: "hidden", label: "Hidden" },
];
const isTab = (value: string | null): value is AdminReviewTab => TABS.some((tab) => tab.id === value);

const LANGUAGES: Record<string, string> = { en: "English", fr: "French", ar: "Arabic" };

type Load = { status: "loading" } | { status: "ready"; items: AdminReview[] } | { status: "error" };

/**
 * Reviews (PLAN.md 7.2): the latest reviews, and hiding one that breaks the rules (insults,
 * personal data, not about the product). A hidden review counts in no rating; it can be shown again.
 */
export function ReviewsAdmin() {
  const { getToken } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: AdminReviewTab = isTab(tabParam) ? tabParam : "visible";
  const withText = params.get("text") === "1";
  const [reviews, setReviews] = useState<Load>({ status: "loading" });
  const [flash, setFlash] = useState<Flash>(null);
  const say = (tone: "good" | "bad", text: string) => setFlash({ tone, text, id: Date.now() });

  const fetchReviews = useCallback(() => {
    adminFetch<AdminReviewsResponse>(`admin/reviews?tab=${tab}${withText ? "&text=1" : ""}`, getToken)
      .then((data) => setReviews({ status: "ready", items: data.reviews }))
      .catch(() => setReviews({ status: "error" }));
  }, [tab, withText, getToken]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const go = (nextTab: AdminReviewTab, nextText: boolean) => {
    if (nextTab === tab && nextText === withText) return;
    setFlash(null);
    setReviews({ status: "loading" });
    const search = new URLSearchParams();
    if (nextTab !== "visible") search.set("tab", nextTab);
    if (nextText) search.set("text", "1");
    router.replace(search.size ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const reload = () => {
    setReviews({ status: "loading" });
    fetchReviews();
  };

  /** Moves the review out of the tab at once, sends the change, and puts it back if it fails. */
  const act = (review: AdminReview, action: "hide" | "show", reason: string) => {
    setReviews((current) => (current.status === "ready" ? { status: "ready", items: current.items.filter((item) => item.id !== review.id) } : current));
    say("good", action === "hide" ? `${review.reviewer}'s review is hidden. Ratings no longer count it.` : `${review.reviewer}'s review is visible again.`);
    adminPost(`admin/reviews/${review.id}/action`, getToken, { action, reason }).catch((err: unknown) => {
      setReviews((current) => (current.status === "ready" ? { status: "ready", items: [review, ...current.items] } : current));
      say("bad", failureText(err, `${review.reviewer}'s review`));
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reviews" intro="The latest reviews from delivered orders. Hide one that insults, shares personal details, or isn't about the product." />
      <div className="flex flex-wrap items-center gap-4">
        <Tabs tabs={TABS} current={tab} onChange={(next) => go(next, withText)} />
        <label className="flex cursor-pointer items-center gap-2 text-[14px] text-foreground">
          <input type="checkbox" checked={withText} onChange={(event) => go(tab, event.target.checked)} className="size-4 accent-[var(--color-mark)]" />
          With text only
        </label>
      </div>
      <FlashBanner key={flash?.id} flash={flash} onDone={() => setFlash(null)} />
      {reviews.status === "loading" ? (
        <ListSkeleton />
      ) : reviews.status === "error" ? (
        <LoadFailed what="The reviews" onRetry={reload} />
      ) : reviews.items.length === 0 ? (
        <Empty text={tab === "hidden" ? "No hidden reviews." : "No reviews yet."} />
      ) : (
        <div className="flex flex-col gap-4">
          {reviews.items.map((review) => (
            <ReviewCard key={review.id} review={review} onAct={act} />
          ))}
        </div>
      )}
    </div>
  );
}

function Stars({ value, label }: { value: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13.5px] text-foreground" aria-label={`${label}: ${value} out of 5`}>
      <span className="tracking-[1px] text-mark" aria-hidden>
        {"★".repeat(value)}
        <span className="text-line">{"★".repeat(5 - value)}</span>
      </span>
      <span className="text-foreground-muted">{label}</span>
    </span>
  );
}

function ReviewCard({ review, onAct }: { review: AdminReview; onAct: (review: AdminReview, action: "hide" | "show", reason: string) => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[16px] font-semibold text-heading">
            {review.product.brand} {review.product.name}
          </h2>
          {review.status === "hidden" && <Pill tone="bad">Hidden</Pill>}
        </div>
        <p className="text-[13px] text-foreground-muted">
          {review.reviewer} · {review.shop.name} · order <span className="font-mono">{review.orderNumber}</span> · {formatWhen(review.createdAt)}
          {review.text && ` · in ${LANGUAGES[review.locale] ?? review.locale}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <Stars value={review.productRating} label="product" />
        <Stars value={review.shopRating} label="shop" />
      </div>
      {review.text ? (
        <p dir="auto" className="whitespace-pre-line text-[14.5px] leading-relaxed text-foreground">
          {review.text}
        </p>
      ) : (
        <p className="text-[13.5px] text-foreground-subtle">Stars only, no text.</p>
      )}
      {review.hiddenReason && (
        <p className="rounded-[14px] bg-surface-muted px-4 py-3 text-[13.5px] text-foreground">
          <span className="font-semibold text-heading">Hidden because: </span>
          {review.hiddenReason}
        </p>
      )}
      {asking ? (
        review.status === "visible" ? (
          <ReasonForm
            label="Why hide it? Kept in the admin record; the buyer isn't told."
            placeholder="e.g. Shares the delivery person's phone number"
            confirm="Hide review"
            danger
            onConfirm={(reason) => onAct(review, "hide", reason)}
            onCancel={() => setAsking(false)}
          />
        ) : (
          <ReasonForm label="Why show it again?" placeholder="e.g. Hidden by mistake" confirm="Show again" onConfirm={(reason) => onAct(review, "show", reason)} onCancel={() => setAsking(false)} />
        )
      ) : (
        <div className="flex flex-wrap gap-2">
          {review.status === "visible" ? (
            <Button kind="danger" onClick={() => setAsking(true)}>
              Hide
            </Button>
          ) : (
            <Button onClick={() => setAsking(true)}>Show again</Button>
          )}
        </div>
      )}
    </Card>
  );
}
