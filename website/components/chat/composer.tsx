"use client";

import { type ChatAbout, type ChatAnswer, type ChatAsk, type ChatThread, type ChatWish, chatProductOf, fileName, formatMad, MAX_CHAT_FILE, MAX_MESSAGE, messageText, shopProductsSearch } from "@neem/marketplace";
import { useLayoutEffect, useRef, useState } from "react";

import { ArrowUpIcon, BoxIcon, CameraIcon, CartIcon, CloseIcon, FileIcon, PhotoIcon, PlusIcon, SparklesIcon, WandIcon } from "@/components/icons";
import { Thumb } from "@/components/market/parts";
import type { ChatDraft } from "@/lib/chat/store";
import { tellTyping } from "@/lib/live";
import { PHOTO_TYPES, readPhoto } from "@/lib/seller/photos";

import { OrderPill } from "./cards";
import { useAnswerWords, useChatKit, useChatTimes } from "./kit";
import { type PickRequest, ProductPicker, useShopProducts, WishForm } from "./sheets";

const ASK = "min-h-9 rounded-full border border-line bg-surface px-3.5 py-1.5 text-start text-[14px] font-medium text-heading hover:border-mark hover:bg-highlight";
const MATCHES = 8;

/** Sends a photo or a PDF chosen, dropped or taken; anything else is refused in words. */
export function useSendFile(send: (draft: ChatDraft) => void) {
  const { t, notify } = useChatKit();
  return async (file: File | undefined) => {
    if (!file) return;
    const wrong = () => notify({ id: "chat", tone: "warning", title: t("alerts.chatFile"), body: t("alerts.chatFileBody") });
    if (file.size === 0 || file.size > MAX_CHAT_FILE) return wrong();
    if (file.type === "application/pdf") {
      const name = fileName(file.name);
      const url = URL.createObjectURL(file);
      return send({ content: { kind: "file", url, name, size: file.size }, file: { kind: "file", blob: file, url, name } });
    }
    if (!file.type.startsWith("image/")) return wrong();
    try {
      const { file: blob, url, width, height } = await readPhoto(file);
      send({ content: { kind: "photo", url, full: url, width, height }, file: { kind: "photo", blob, url, name: "" } });
    } catch {
      wrong();
    }
  };
}

/**
 * The field at the bottom of a chat: what goes with the message above it, + for everything else that
 * can be brought in, and for a buyer starting out the usual questions, sent in one press.
 */
export function Composer({ shop, chat, about, onAbout, asks, picking, onPick, onSend }: {
  shop: string;
  chat: ChatThread;
  about: ChatAbout | null;
  onAbout: (about: ChatAbout | null) => void;
  asks: boolean;
  picking: PickRequest | null;
  onPick: (request: PickRequest | null) => void;
  onSend: (draft: ChatDraft) => void;
}) {
  const { t, side } = useChatKit();
  const [text, setText] = useState("");
  const [tray, setTray] = useState(false);
  const [wishing, setWishing] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const words = messageText(text);
  const ready = words !== null || about !== null;
  const questions: readonly ChatAsk[] = about?.kind === "order" ? ["whereOrder", "changeAddress"] : about ? ["available", "deliveryTime"] : ["deliveryTime", "returns"];

  // As tall as what is written, up to a few lines.
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "0";
    element.style.height = `${Math.min(140, element.scrollHeight)}px`;
  }, [text]);

  const submit = () => {
    if (!ready) return;
    onSend({ text: words ?? "", about });
    setText("");
    onAbout(null);
  };
  const ask = (question: ChatAsk) => {
    onSend({ text: t(`market.chat.ask.${question}`), about, content: { kind: "ask", ask: question }, sending: { kind: "ask", ask: question } });
    onAbout(null);
  };
  const attach = (thing: ChatAbout) => {
    onAbout(thing);
    setTray(false);
    field.current?.focus();
  };
  return (
    <div className="space-y-2.5">
      {asks && !text && !tray && (
        <div className="flex flex-wrap gap-2">
          {questions.map((question) => (
            <button key={question} type="button" onClick={() => ask(question)} className={ASK}>
              {t(`market.chat.ask.${question}`)}
            </button>
          ))}
        </div>
      )}
      {about && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface p-2">
          {about.kind === "product" ? (
            <Thumb path={about.imagePath} icon={about.icon} size={40} />
          ) : (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-highlight text-mark">
              <BoxIcon size={18} />
            </span>
          )}
          <span className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-snug font-medium text-heading">{about.kind === "product" ? <bdi>{about.name}</bdi> : t("market.chat.order", { number: about.number })}</span>
          <button type="button" aria-label={t("market.chat.removeAbout")} onClick={() => onAbout(null)} className="flex size-10 shrink-0 items-center justify-center rounded-full text-foreground-muted hover:bg-surface-muted hover:text-heading">
            <CloseIcon size={16} />
          </button>
        </div>
      )}
      {tray && (
        <Tray
          orders={chat.orders}
          onProduct={(tryOn) => {
            setTray(false);
            onPick({ tryOn });
          }}
          onWish={() => {
            setTray(false);
            setWishing(true);
          }}
          onOrder={attach}
          onSend={(draft) => {
            setTray(false);
            onSend(draft);
          }}
        />
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}>
        <button
          type="button"
          aria-label={t(tray ? "market.chat.closeAdd" : "market.chat.add")}
          title={t(tray ? "market.chat.closeAdd" : "market.chat.add")}
          aria-expanded={tray}
          onClick={() => setTray(!tray)}
          className={`flex h-[50px] w-11 shrink-0 items-center justify-center rounded-full text-mark hover:bg-highlight ${tray ? "bg-highlight" : ""}`}>
          <PlusIcon size={24} strokeWidth={2} className={`transition-transform duration-200 motion-reduce:transition-none ${tray ? "rotate-45" : ""}`} />
        </button>
        <div className="flex min-w-0 flex-1 items-end gap-1 rounded-[26px] border border-line bg-surface py-1 ps-4 pe-1 focus-within:border-mark">
          <textarea
            ref={field}
            rows={1}
            value={text}
            dir="auto"
            maxLength={MAX_MESSAGE}
            placeholder={t("market.chat.placeholder")}
            aria-label={t("market.chat.placeholder")}
            onChange={(event) => {
              setText(event.target.value);
              tellTyping(event.target.value.trim() !== "");
            }}
            onKeyDown={(event) => {
              // Enter sends on a computer; a phone's keyboard keeps it for a new line.
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || !window.matchMedia("(pointer: fine)").matches) return;
              event.preventDefault();
              submit();
            }}
            className="no-scrollbar min-h-[40px] flex-1 resize-none bg-transparent py-[9px] text-[16px] leading-[22px] text-foreground outline-none placeholder:text-foreground-muted focus-visible:outline-none rtl:placeholder:text-right"
          />
          <button
            type="submit"
            disabled={!ready}
            aria-label={t("market.chat.send")}
            title={t("market.chat.send")}
            className={`flex size-10 shrink-0 items-center justify-center rounded-full ${ready ? "btn-primary" : "bg-surface-muted text-foreground-muted"}`}>
            <ArrowUpIcon size={19} strokeWidth={2.2} />
          </button>
        </div>
      </form>
      <ProductPicker
        request={picking}
        shop={shop}
        onClose={() => onPick(null)}
        onPick={(product, simulate) => {
          onPick(null);
          if (side === "buyer") attach(product);
          else onSend({ about: product, content: { kind: "product", simulate }, sending: { kind: simulate ? "simulate" : "product" } });
        }}
      />
      {side === "buyer" && (
        <WishForm
          open={wishing}
          onClose={() => setWishing(false)}
          onSend={(wish) => {
            setWishing(false);
            onSend({ content: { kind: "wish", ...wish }, sending: { kind: "wish", ...wish } });
          }}
        />
      )}
    </div>
  );
}

const TILE = "group flex w-[88px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1.5 text-center text-[13px] leading-tight font-medium text-heading hover:bg-surface-muted has-focus-visible:outline-2 has-focus-visible:outline-mark";
const GLYPH = "flex size-[52px] items-center justify-center rounded-[18px]";
const SOFT = `${GLYPH} bg-highlight text-mark`;

/** What can be brought into the conversation (PLAN.md 7.12). */
function Tray({ orders, onProduct, onWish, onOrder, onSend }: { orders: ChatThread["orders"]; onProduct: (tryOn: boolean) => void; onWish: () => void; onOrder: (about: ChatAbout) => void; onSend: (draft: ChatDraft) => void }) {
  const { t, side, locale } = useChatKit();
  const times = useChatTimes();
  const sendFile = useSendFile(onSend);
  const [choosing, setChoosing] = useState(false);
  const file = (key: "photo" | "camera" | "file", Icon: typeof FileIcon, accept: string, className = "") => (
    <label key={key} className={`${TILE} ${className}`}>
      <input
        type="file"
        accept={accept}
        {...(key === "camera" && { capture: "environment" as const })}
        className="sr-only"
        onChange={(event) => {
          void sendFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <span className={SOFT}>
        <Icon size={23} />
      </span>
      {t(`market.chat.tile.${key}`)}
    </label>
  );
  if (choosing)
    return (
      <section className="rounded-2xl border border-line bg-surface p-2">
        <h3 className="px-2 pt-1.5 pb-1 text-[15px] font-semibold text-heading">{t("market.chat.ordersTitle")}</h3>
        <ul>
          {orders.map((order) => (
            <li key={order.number}>
              <button type="button" onClick={() => onOrder({ kind: "order", number: order.number, status: order.status, total: order.total })} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-start hover:bg-surface-muted">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium text-heading">{t("market.chat.order", { number: order.number })}</span>
                  <span className="block text-[13px] text-foreground-muted">{`${times.day(order.at)} · ${formatMad(order.total, locale)}`}</span>
                </span>
                <OrderPill status={order.status} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  const tile = (key: "product" | "tryOn" | "wish" | "order", Icon: typeof FileIcon, onPress: () => void, strong = false) => (
    <button key={key} type="button" onClick={onPress} className={TILE}>
      <span className={strong ? `${GLYPH} bg-brand text-on-brand` : SOFT}>
        <Icon size={23} />
      </span>
      {t(`market.chat.tile.${key}`)}
    </button>
  );
  return (
    <div className="flex flex-wrap justify-around gap-y-2 rounded-2xl border border-line bg-surface p-2 sm:justify-start sm:gap-x-1">
      {tile("product", CartIcon, () => onProduct(false))}
      {side === "shop" ? tile("tryOn", SparklesIcon, () => onProduct(true), true) : tile("wish", WandIcon, onWish, true)}
      {orders.length > 0 && tile("order", BoxIcon, () => setChoosing(true))}
      {file("photo", PhotoIcon, PHOTO_TYPES)}
      {file("camera", CameraIcon, "image/*", "pointer-fine:hidden")}
      {file("file", FileIcon, "application/pdf")}
    </div>
  );
}

const READY = "flex shrink-0 items-center gap-3 rounded-2xl border border-line bg-surface py-2 pe-4 ps-3 text-start hover:border-mark hover:bg-highlight";

/**
 * For a shop, over the field: the true answer to what the buyer just asked, and the shop's own
 * products for what they are looking for, each sent in one press.
 */
export function ReadyAnswers({ answers, wish, shop, onSend }: { answers: readonly ChatAnswer[]; wish: ChatWish | null; shop: string; onSend: (draft: ChatDraft) => void }) {
  const { t, locale } = useChatKit();
  const words = useAnswerWords();
  const path = wish && shop ? shopProductsSearch(shop, { wish }) : null;
  const { cards, current } = useShopProducts(path);
  const matches = path && current && cards ? cards.slice(0, MATCHES) : [];
  if (answers.length === 0 && matches.length === 0) return null;
  const send = <span className="text-[14px] font-semibold text-mark">{t("market.chat.sendAnswer")}</span>;
  return (
    <section aria-label={t(answers.length > 0 ? "market.chat.answers" : "market.chat.match")}>
      <p className="text-[14px] font-semibold text-heading">{t(answers.length > 0 ? "market.chat.answers" : "market.chat.match")}</p>
      {answers.length > 0 && <p className="text-[12.5px] text-foreground-muted">{t("market.chat.answersHint")}</p>}
      <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-0.5 lg:flex-wrap lg:overflow-visible">
        {answers.map((answer) => {
          const { title, body } = words(answer);
          return (
            <button key={answer.to} type="button" onClick={() => onSend({ text: [title, body].filter(Boolean).join(". "), content: { kind: "answer", answer }, sending: { kind: "answer", to: answer.to } })} className={READY}>
              <span className="max-w-[260px] min-w-0">
                <span className="block truncate text-[14px] font-semibold text-heading">{title}</span>
                {body && <span className="block truncate text-[13px] text-foreground-muted">{body}</span>}
              </span>
              {send}
            </button>
          );
        })}
        {matches.map((card) => (
          <button key={card.slug} type="button" onClick={() => onSend({ about: chatProductOf(card), content: { kind: "product", simulate: false }, sending: { kind: "product" } })} className={READY}>
            <Thumb path={card.imagePath} icon={card.icon} size={40} />
            <span className="max-w-[170px] min-w-0">
              <span dir="auto" className="block truncate text-[14px] font-medium text-heading rtl:text-right">
                {card.name}
              </span>
              <span className="block text-[13px] text-foreground-muted">{formatMad(card.price, locale)}</span>
            </span>
            {send}
          </button>
        ))}
      </div>
    </section>
  );
}
