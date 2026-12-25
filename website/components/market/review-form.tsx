"use client";

import { checkReview, type OrderDetail, REVIEW_TEXT_MAX } from "@neem/marketplace";
import { useState } from "react";

import { StarIcon } from "@/components/icons";
import { ApiError } from "@/lib/market/api";

import { useMarket } from "./context";
import type { Send } from "./order";
import { FIELD, PRIMARY, Thumb } from "./parts";

/** A rating for each product (a few words if they like) and one for the shop, as in the app. */
export function ReviewForm({ order, send, onDone }: { order: OrderDetail; send: Send; onDone: () => void }) {
  const { t, locale, notify } = useMarket();
  const items = order.items.filter((item) => item.reviewable);
  const [ratings, setRatings] = useState<Record<string, number>>(() => Object.fromEntries(items.map((item) => [item.id, item.review?.rating ?? 0])));
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(items.map((item) => [item.id, item.review?.text ?? ""])));
  const [shopRating, setShopRating] = useState(order.shopRating ?? 0);
  const [tried, setTried] = useState(false);
  const check = checkReview(
    { shopRating, items: items.map((item) => ({ id: item.id, rating: ratings[item.id], text: texts[item.id] })) },
    items.map((item) => item.id),
  );
  const submit = () => {
    setTried(true);
    if (!check.ok) return;
    const { review } = check;
    onDone();
    const id = `review:${order.number}`;
    notify({ id, tone: "good", title: t(order.shopRating === null ? "reviews.thanks" : "reviews.updated") });
    send(
      (before) => ({
        ...before,
        shopRating: review.shopRating,
        items: before.items.map((item) => {
          const given = review.items.find((entry) => entry.id === item.id);
          return given ? { ...item, review: { rating: given.rating, text: given.text } } : item;
        }),
      }),
      { path: "review", method: "PUT", json: { ...review, locale } },
      (err) => notify({ id, tone: "bad", title: t("reviews.failedTitle"), body: err instanceof ApiError && err.status === 409 ? t("reviews.closed") : t("reviews.failed") }),
    );
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}>
      <p className="text-[14px] text-foreground-muted">{t("reviews.hint")}</p>
      <ul className="mt-2 divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="py-4">
            <div className="flex items-center gap-3">
              <Thumb path={item.imagePath} icon={item.icon} size={52} />
              <p className="min-w-0 text-[15px] font-semibold text-heading" dir="auto">
                {item.name}
              </p>
            </div>
            <StarPicker label={t("reviews.rateProduct", { product: item.name })} value={ratings[item.id] ?? 0} onChange={(rating) => setRatings((all) => ({ ...all, [item.id]: rating }))} />
            <textarea
              value={texts[item.id]}
              onChange={(event) => setTexts((all) => ({ ...all, [item.id]: event.target.value }))}
              maxLength={REVIEW_TEXT_MAX}
              rows={3}
              dir="auto"
              aria-label={t("reviews.textLabel", { product: item.name })}
              placeholder={t("reviews.textPlaceholder")}
              className={`${FIELD} mt-2 h-auto py-3 rtl:placeholder:text-right`}
            />
          </li>
        ))}
        <li className="py-4">
          <p className="text-[15px] font-semibold text-heading">{t("reviews.shopTitle", { shop: order.shop.name })}</p>
          <p className="text-[13.5px] text-foreground-muted">{t("reviews.shopHint")}</p>
          <StarPicker label={t("reviews.rateShop", { shop: order.shop.name })} value={shopRating} onChange={setShopRating} />
        </li>
      </ul>
      {tried && !check.ok && (
        <p role="alert" className="mb-3 text-[14px] font-medium text-danger">
          {t(check.problem === "shop_rating" && Object.values(ratings).every(Boolean) ? "reviews.rateShopMissing" : "reviews.rateEachProduct")}
        </p>
      )}
      <button type="submit" className={`${PRIMARY} w-full`}>
        {t(order.shopRating === null ? "reviews.send" : "reviews.save")}
      </button>
    </form>
  );
}

function StarPicker({ value, onChange, label }: { value: number; onChange: (rating: number) => void; label: string }) {
  const { t } = useMarket();
  return (
    <fieldset className="mt-1.5 -ms-2 flex">
      <legend className="sr-only">{label}</legend>
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className={`flex size-11 cursor-pointer items-center justify-center rounded-full outline-mark has-focus-visible:outline-2 ${value >= star ? "text-[var(--neem-plus-honey)]" : "text-foreground-subtle/45"}`}>
          <input type="radio" name={label} value={star} checked={value === star} onChange={() => onChange(star)} aria-label={t("reviews.starsOf", { count: star })} className="sr-only" />
          <StarIcon size={30} />
        </label>
      ))}
    </fieldset>
  );
}
