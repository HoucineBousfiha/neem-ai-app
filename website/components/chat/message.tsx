"use client";

import type { ChatWish, ShownMessage } from "@neem/marketplace";
import { memo } from "react";

import { FlagIcon, InfoIcon } from "@/components/icons";

import { AnswerCard, FileCard, InviteCard, OrderCard, PhotoCard, ProductCard, WishCard } from "./cards";
import { useChatKit, useChatTimes } from "./kit";

type Props = {
  message: ShownMessage;
  /** Who the chat is with. */
  name: string;
  /** The shop's slug, whichever side reads. */
  shop: string;
  /** The last of a few in a row: its time shows. */
  last: boolean;
  /** The other side has read up to here. */
  seen: boolean;
  onRetry: (id: string) => void;
  /** A shop answers what a buyer is looking for. */
  onSuggest: (wish: ChatWish) => void;
};

/**
 * One message: mine at the end in the brand's green, the other side's at the start on a card, with
 * Report beside its time. What it brings (a product, an order, a photo…) sits above its words.
 */
export const Message = memo(function Message({ message, name, shop, last, seen, onRetry, onSuggest }: Props) {
  const { t, side, report } = useChatKit();
  const times = useChatTimes();
  const mine = message.from === side;
  const { content, about, removed } = message;
  // A question tapped reads in each one's own language; an answer's card says it all.
  const text = removed ? t("market.chat.removed") : content?.kind === "ask" ? t(`market.chat.ask.${content.ask}`) : content?.kind === "answer" ? "" : message.text;
  const small = "mt-1 px-1 text-[12px] text-foreground-muted";
  const what = text || (content?.kind === "file" ? content.name : content?.kind === "photo" ? t("market.chat.photo") : about?.kind === "product" ? about.name : null);
  return (
    <li className={`flex flex-col ${mine ? "items-end" : "items-start"} ${last || !mine ? "pb-3" : "pb-1.5"}`}>
      <div className={`flex max-w-[86%] flex-col gap-1.5 sm:max-w-[min(78%,520px)] ${mine ? "items-end" : "items-start"}`}>
        {about?.kind === "product" && (content?.kind === "product" && content.simulate ? <InviteCard product={about} shop={shop} shopName={name} /> : <ProductCard product={about} shop={shop} />)}
        {about?.kind === "order" && <OrderCard order={about} />}
        {content?.kind === "answer" && <AnswerCard answer={content.answer} />}
        {content?.kind === "wish" && <WishCard wish={content} onSuggest={side === "shop" ? () => onSuggest(content) : undefined} />}
        {content?.kind === "photo" && <PhotoCard id={message.id} url={content.url} full={content.full} width={content.width} height={content.height} sending={!!message.state} />}
        {content?.kind === "file" && <FileCard url={content.url} name={content.name} bytes={content.size} />}
        {text && (
          <p
            dir="auto"
            className={`max-w-full rounded-[20px] px-4 py-2.5 text-[15.5px] leading-[1.45] break-words whitespace-pre-line ${
              mine && !removed ? `rounded-ee-md bg-brand text-on-brand ${message.state ? "opacity-75" : ""}` : `border border-line bg-surface ${removed ? "text-foreground-muted" : "text-foreground"}`
            }`}>
            {text}
          </p>
        )}
      </div>
      {message.state === "failed" ? (
        <button type="button" onClick={() => onRetry(message.id)} className="mt-1 flex min-h-8 items-center gap-1.5 rounded-full px-1 text-[13px] font-medium text-danger hover:underline">
          <InfoIcon size={15} />
          {t("market.chat.notSent")}
        </button>
      ) : mine ? (
        (last || seen) && <p className={small}>{message.state ? t("market.chat.sending") : [times.time(message.at), seen && t("market.chat.seen")].filter(Boolean).join(" · ")}</p>
      ) : (
        <p className={`${small} flex items-center gap-3`}>
          {times.time(message.at)}
          {!removed && (
            <button type="button" aria-label={t("market.chat.reportMessage")} onClick={() => report({ kind: "message", subject: message.id, label: name, content: what })} className="-my-1.5 flex min-h-8 items-center gap-1 rounded-full px-1 hover:text-heading hover:underline">
              <FlagIcon size={12} />
              {t("market.chat.report")}
            </button>
          )}
        </p>
      )}
    </li>
  );
});
