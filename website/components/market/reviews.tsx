"use client";

import type { ProductReviews } from "@neem/lib/server/marketplace/product-reviews";
import { useState } from "react";

import { asGuest, marketFetch } from "@/lib/market/api";
import { isolate } from "@/lib/market/t";

import { useMarket } from "./context";
import { formatDay } from "./dates";
import { CARD, SECONDARY, Skeleton, Stars } from "./parts";

/** What buyers who received the product say: the rating, how the stars spread, then each review. */
export function Reviews({ slug, first }: { slug: string; first: ProductReviews }) {
  const { t, web, locale, notify } = useMarket();
  const [more, setMore] = useState<ProductReviews["reviews"]>([]);
  const [next, setNext] = useState(first.next);
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const page = await marketFetch<ProductReviews>(`marketplace/products/${encodeURIComponent(slug)}/reviews?before=${encodeURIComponent(next!)}`, asGuest);
      setMore((all) => [...all, ...page.reviews]);
      setNext(page.next);
    } catch {
      notify({ id: "reviews", tone: "bad", title: t("reviews.loadFailed"), body: web("offline") });
    }
    setLoading(false);
  };
  return (
    <section id="reviews" aria-labelledby="reviews-title" className={`${CARD} scroll-mt-[calc(var(--bar)+64px)] p-5`}>
      <h2 id="reviews-title" className="text-[18px] font-semibold text-heading">
        {t("reviews.sectionTitle")}
      </h2>
      {first.ratingAvg === null ? (
        <p className="mt-2 text-[14.5px] text-foreground-muted">{t("reviews.none")}</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-10 gap-y-4">
            <div>
              <p className="text-[40px] leading-none font-semibold text-heading">{(first.ratingAvg / 100).toFixed(1)}</p>
              <div className="mt-2">
                <Stars value={first.ratingAvg / 100} size={16} label={t("reviews.summaryLabel", { rating: (first.ratingAvg / 100).toFixed(1), count: first.count })} />
              </div>
              <p className="mt-1 text-[13px] text-foreground-muted">{t("reviews.count", { count: first.count })}</p>
            </div>
            <ul className="min-w-[220px] flex-1 space-y-1.5">
              {first.distribution.map((count, index) => (
                <li key={index} aria-label={t("reviews.barLabel", { stars: 5 - index, count })} className="flex items-center gap-3 text-[13px] text-foreground-muted tabular-nums">
                  <span className="w-2">{5 - index}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                    <span className="block h-full rounded-full bg-[var(--neem-plus-honey)]" style={{ width: `${(count / first.count) * 100}%` }} />
                  </span>
                  <span className="w-6 text-end">{count}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="mt-5 divide-y divide-line border-t border-line">
            {[...first.reviews, ...more].map((review) => (
              <li key={review.id} className="py-4">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <Stars value={review.rating} label={t("reviews.starsOf", { count: review.rating })} />
                  <span className="text-[14px] font-semibold text-heading" dir="auto">
                    {review.author}
                  </span>
                  <span className="text-[13px] text-foreground-muted">{formatDay(review.createdAt, locale)}</span>
                </div>
                {review.text && (
                  <p dir="auto" lang={review.locale} className="mt-2 text-[14.5px] leading-relaxed whitespace-pre-line text-foreground">
                    {review.text}
                  </p>
                )}
                <p className="mt-1.5 text-[12.5px] text-foreground-muted">
                  {t("reviews.verified")} · {t("reviews.meta", { variant: isolate(review.variant), shop: isolate(review.shop) })}
                </p>
              </li>
            ))}
            {loading && (
              <li className="space-y-2 py-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-4/5" />
              </li>
            )}
          </ul>
          {next && !loading && (
            <button type="button" onClick={load} className={SECONDARY}>
              {t("reviews.more")}
            </button>
          )}
        </>
      )}
    </section>
  );
}
