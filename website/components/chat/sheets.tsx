"use client";

import { type ChatProduct, chatProductOf, type ChatWish, formatMad, MAX_WISH_CONCERNS, shopProductsSearch, WISH_BUDGETS } from "@neem/marketplace";
import type { ListingCard } from "@neem/lib/server/marketplace/catalog";
import { useEffect, useState } from "react";

import { SearchIcon } from "@/components/icons";
import { DialogFrame } from "@/components/market/dialog";
import { FIELD, PRIMARY, SECONDARY, Skeleton, Thumb } from "@/components/market/parts";
import { asGuest, marketFetch } from "@/lib/market/api";

import { Price } from "./cards";
import { useChatKit } from "./kit";

const TYPING_DELAY_MS = 250;

export type PickRequest = { /** Only what can be tried on a face. */ tryOn?: boolean; /** Only what is made for this. */ wish?: ChatWish | null };

/** The shop's products found for a search; the last ones stay while the next ones come. */
export function useShopProducts(path: string | null) {
  const [found, setFound] = useState<{ path: string; cards: ListingCard[] | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    let gone = false;
    marketFetch<{ cards: ListingCard[] }>(path, asGuest).then(
      ({ cards }) => !gone && setFound({ path, cards }),
      () => !gone && setFound((now) => ({ path, cards: now?.cards ?? null })),
    );
    return () => {
      gone = true;
    };
  }, [path, attempt]);
  return { cards: found?.cards ?? null, current: found?.path === path, failed: found !== null && found.path === path && found.cards === null, retry: () => (setFound(null), setAttempt((n) => n + 1)) };
}

/** A product for the conversation, from the shop's own: the shop shows it, or invites the buyer to try it; the buyer asks about it. */
export function ProductPicker({ request, shop, onClose, onPick }: { request: PickRequest | null; shop: string; onClose: () => void; onPick: (product: ChatProduct, simulate: boolean) => void }) {
  const { t, side } = useChatKit();
  return (
    <DialogFrame open={request !== null} onClose={onClose} closeLabel={t("market.chat.closeAdd")} title={t(side === "buyer" ? "market.chat.pick.buyerTitle" : request?.tryOn ? "market.chat.pick.tryTitle" : "market.chat.pick.shopTitle")}>
      {request && <Products request={request} shop={shop} onPick={onPick} />}
    </DialogFrame>
  );
}

function Products({ request: { tryOn = false, wish = null }, shop, onPick }: { request: PickRequest; shop: string; onPick: (product: ChatProduct, simulate: boolean) => void }) {
  const { t, side } = useChatKit();
  const [query, setQuery] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setWords(query.trim()), query ? TYPING_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [query]);
  // Words widen a wish: the shop may know better.
  const { cards, failed, retry } = useShopProducts(shop ? shopProductsSearch(shop, { words, tryOn, wish: words ? null : wish }) : null);
  return (
    <div className="min-h-[52dvh] sm:min-h-[420px]">
      {wish && !words && <p className="mb-3 text-[14px] text-foreground-muted">{t("market.chat.pick.forWish")}</p>}
      <label className="relative block">
        <SearchIcon size={17} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-foreground-muted" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("market.chat.pick.search")} aria-label={t("market.chat.pick.search")} autoComplete="off" className={`${FIELD} rounded-full ps-11`} />
      </label>
      {cards ? (
        cards.length === 0 ? (
          <div role="status" className="py-8 text-center">
            <p className="text-[16px] font-semibold text-heading">{t("market.chat.pick.empty")}</p>
            <p className="mt-1 text-[14.5px] text-foreground-muted">{t(tryOn && !words ? "market.chat.pick.emptyTry" : "market.chat.pick.emptyBody")}</p>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {cards.map((card) => (
              <li key={card.slug} className="relative flex items-center gap-3 py-3">
                <Thumb path={card.imagePath} icon={card.icon} size={64} />
                <span className="min-w-0 flex-1">
                  <button type="button" onClick={() => onPick(chatProductOf(card), tryOn)} className="line-clamp-2 text-start text-[15px] leading-snug font-medium text-foreground after:absolute after:inset-0 hover:underline">
                    <bdi>{`${card.brand} ${card.name}`}</bdi>
                  </button>
                  <Price price={card.price} compareAt={card.compareAtPrice} />
                  {side === "shop" && !tryOn && card.simulatable && (
                    <button type="button" onClick={() => onPick(chatProductOf(card), true)} className="relative z-10 min-h-8 text-[13px] font-semibold text-mark underline-offset-2 hover:underline">
                      {t("market.chat.pick.invite")}
                    </button>
                  )}
                </span>
                {side === "shop" && (
                  <span aria-hidden="true" className={`${SECONDARY} !min-h-10 shrink-0 px-4`}>
                    {t("market.chat.pick.send")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )
      ) : failed ? (
        <div role="alert" className="py-8 text-center">
          <p className="text-[14.5px] text-foreground-muted">{t("market.chat.pick.loadFailed")}</p>
          <button type="button" onClick={retry} className={`${SECONDARY} mt-4`}>
            {t("alerts.retry")}
          </button>
        </div>
      ) : (
        <div aria-busy="true" className="mt-5 space-y-5">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-3">
              <Skeleton className="size-16" />
              <span className="flex-1 space-y-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-1/3" />
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Help me choose": what the skin needs and a budget, sent to the shop as one card. */
export function WishForm({ open, onClose, onSend }: { open: boolean; onClose: () => void; onSend: (wish: ChatWish) => void }) {
  const { t } = useChatKit();
  const [concerns, setConcerns] = useState<string[]>([]);
  const [budget, setBudget] = useState<number | null>(null);
  const send = () => {
    onSend({ concerns, budget });
    setConcerns([]);
    setBudget(null);
  };
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      closeLabel={t("market.chat.closeAdd")}
      title={t("market.chat.wish.title")}
      footer={
        <button type="button" disabled={concerns.length === 0} onClick={send} className={`${PRIMARY} w-full`}>
          {t("market.chat.wish.send")}
        </button>
      }>
      <Wish concerns={concerns} budget={budget} onConcerns={setConcerns} onBudget={setBudget} />
    </DialogFrame>
  );
}

function Wish({ concerns, budget, onConcerns, onBudget }: { concerns: string[]; budget: number | null; onConcerns: (concerns: string[]) => void; onBudget: (budget: number | null) => void }) {
  const { t, locale, concerns: all } = useChatKit();
  const chip = (on: boolean) => `flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] px-4 text-[14.5px] font-medium has-focus-visible:outline-2 has-focus-visible:outline-mark pointer-fine:min-h-10 ${on ? "border-mark bg-highlight text-heading" : "border-line bg-surface text-foreground hover:border-mark/60 hover:bg-surface-muted"}`;
  return (
    <>
      <p className="text-[14.5px] leading-relaxed text-foreground-muted">{t("market.chat.wish.body")}</p>
      <fieldset className="mt-5">
        <legend className="mb-2.5 text-[15px] font-semibold text-heading">{t("market.chat.wish.concerns", { count: MAX_WISH_CONCERNS })}</legend>
        <div className="flex flex-wrap gap-2">
          {all.map(([id, name]) => {
            const on = concerns.includes(id);
            return (
              <label key={id} className={chip(on)}>
                <input type="checkbox" checked={on} onChange={() => onConcerns(on ? concerns.filter((one) => one !== id) : [...concerns, id].slice(-MAX_WISH_CONCERNS))} className="sr-only" />
                {name}
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="mt-6">
        <legend className="mb-2.5 text-[15px] font-semibold text-heading">{t("market.chat.wish.budget")}</legend>
        <div className="flex flex-wrap gap-2">
          {[null, ...WISH_BUDGETS].map((amount) => (
            <label key={amount ?? "any"} className={chip(budget === amount)}>
              <input type="radio" name="budget" checked={budget === amount} onChange={() => onBudget(amount)} className="sr-only" />
              {amount === null ? t("market.chat.wish.anyBudget") : t("market.chat.wish.upTo", { amount: formatMad(amount, locale) })}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
