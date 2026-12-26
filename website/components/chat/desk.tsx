"use client";

import { type ChatAbout, type ChatSummary, type ChatThread, type ChatWish, endsGroup, lastSeen, openWish } from "@neem/marketplace";
import { chatRef } from "@neem/shared/live/presence";
import { MAX_CHATS_WATCHED } from "@neem/shared/live/protocol";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { ArrowRightIcon, BoxIcon, CartIcon, ChatIcon, DotsIcon, FileIcon, PhotoIcon, SearchIcon, SparklesIcon, VerifiedIcon } from "@/components/icons";
import { DialogFrame } from "@/components/market/dialog";
import { PANEL, useCloseOutside } from "@/components/market/hover-panel";
import { CARD, SECONDARY, Skeleton } from "@/components/market/parts";
import { type ChatDraft, opened, openingOf, useChat, useChats } from "@/lib/chat/store";
import { tellTyping, useChatsShown, usePresence } from "@/lib/live";

import { ChatAvatar, TypingDots } from "./avatar";
import { Composer, ReadyAnswers, useSendFile } from "./composer";
import { sameDay, useChatKit, useChatTimes, useLastLine } from "./kit";
import { Message } from "./message";
import type { PickRequest } from "./sheets";

const WIDE = "(min-width: 1280px)";
const BRINGS = { product: CartIcon, order: BoxIcon, simulate: SparklesIcon, wish: SearchIcon, photo: PhotoIcon, file: FileIcon } as const;

const useLooking = () =>
  useSyncExternalStore(
    (tell) => {
      document.addEventListener("visibilitychange", tell);
      return () => document.removeEventListener("visibilitychange", tell);
    },
    () => document.visibilityState === "visible",
    () => false,
  );

/**
 * Messages on the website (PLAN.md 7.12), the same for a buyer and a shop: the conversations beside
 * the open one on a wide screen, one at a time on others, and the chat over the whole page on a
 * phone. The open one lives in the address (`?with=`). `tall` is the height it has under the page's head.
 */
export function ChatDesk({ tall }: { tall: string }) {
  const { side, web, t } = useChatKit();
  const open = useSearchParams().get("with");
  const { list, chats } = useChats(side);
  useChatsShown(side, useMemo(() => chats?.filter((chat) => !chat.block).slice(0, MAX_CHATS_WATCHED).map((chat) => chat.key) ?? [], [chats]));
  // At once, without asking the server for the page again. A wide screen keeps one step in its history.
  const go = useCallback((key: string | null) => {
    const { pathname, search } = window.location;
    const next = key ? `${pathname}?with=${encodeURIComponent(key)}` : pathname;
    if (window.matchMedia(WIDE).matches && search) window.history.replaceState(null, "", next);
    else window.history.pushState(null, "", next);
  }, []);

  // Nothing to choose between: the page says what this place is for.
  if (!open && chats?.length === 0)
    return (
      <div className={`${CARD} flex flex-col items-center px-6 py-14 text-center`}>
        <span className="flex size-16 items-center justify-center rounded-full bg-highlight text-mark">
          <ChatIcon size={28} />
        </span>
        <h2 className="mt-4 text-[19px] font-semibold text-heading">{t("market.chat.emptyTitle")}</h2>
        <p className="mt-1.5 max-w-[420px] text-[15px] leading-relaxed text-pretty text-foreground-muted">{t(side === "buyer" ? "market.chat.emptyBody" : "market.chat.shopEmptyBody")}</p>
      </div>
    );
  return (
    <div style={{ "--tall": `max(460px, ${tall})` } as React.CSSProperties} className="xl:grid xl:h-[var(--tall)] xl:grid-cols-[320px_minmax(0,1fr)] xl:overflow-hidden xl:rounded-xl xl:border xl:border-line xl:bg-surface">
      <section aria-label={t("market.chat.title")} className={`xl:min-h-0 xl:overflow-y-auto xl:border-e xl:border-line ${open ? "hidden xl:block" : ""}`}>
        {list.status === "error" ? (
          <div role="alert" className={`${CARD} flex flex-col items-center px-6 py-10 text-center xl:border-0`}>
            <p className="text-[15px] text-foreground-muted">{t("market.chat.loadFailed")}</p>
            <button type="button" onClick={() => void list.reload()} className={`${SECONDARY} mt-4`}>
              {t("alerts.retry")}
            </button>
          </div>
        ) : chats ? (
          <ul className="overflow-hidden rounded-xl border border-line bg-surface max-xl:divide-y max-xl:divide-line xl:space-y-0.5 xl:rounded-none xl:border-0 xl:p-2">
            {chats.map((chat) => (
              <li key={chat.key}>
                <Row chat={chat} on={chat.key === open} onOpen={() => go(chat.key)} />
              </li>
            ))}
          </ul>
        ) : (
          <div aria-busy="true" className="space-y-6 p-4">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="size-12 !rounded-full" />
                <span className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3.5 w-4/5" />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      {open ? (
        <Conversation key={open} chatKey={open} hint={chats?.find((chat) => chat.key === open) ?? null} onBack={() => go(null)} />
      ) : (
        <div className="hidden flex-col items-center justify-center bg-canvas px-10 text-center xl:flex">
          <span className="flex size-16 items-center justify-center rounded-full bg-highlight text-mark">
            <ChatIcon size={28} />
          </span>
          <h2 className="mt-4 text-[18px] font-semibold text-heading">{web("choose")}</h2>
          <p className="mt-1.5 max-w-[380px] text-[14.5px] leading-relaxed text-pretty text-foreground-muted">{web(side === "buyer" ? "chooseBuyer" : "chooseShop")}</p>
        </div>
      )}
    </div>
  );
}

function Row({ chat, on, onOpen }: { chat: ChatSummary; on: boolean; onOpen: () => void }) {
  const { t, side } = useChatKit();
  const times = useChatTimes();
  const presence = usePresence();
  const ref = chatRef(side, chat.key);
  const online = !chat.block && presence.online.has(ref);
  const typing = !chat.block && presence.typing.has(ref);
  const { last } = chat;
  const said = useLastLine()(chat);
  const mine = !typing && last.from === side && !last.removed;
  const Brings = last.brings && !typing ? BRINGS[last.brings] : null;
  const waiting = chat.unread > 0;
  return (
    <button type="button" aria-current={on || undefined} onClick={onOpen} className={`flex w-full items-center gap-3 px-4 py-3 text-start xl:rounded-lg xl:px-2.5 ${on ? "bg-highlight" : "hover:bg-surface-muted"}`}>
      <ChatAvatar name={chat.name} logoPath={chat.logoPath} size={48} online={online} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate text-[15.5px] font-semibold text-heading">
            <bdi>{chat.name ?? t("market.chat.buyer")}</bdi>
            {online && <span className="sr-only">, {t("market.chat.online")}</span>}
          </span>
          <span className="shrink-0 text-[12.5px] text-foreground-muted">{sameDay(last.at, new Date().toISOString()) ? times.time(last.at) : times.day(last.at)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          {Brings && <Brings size={15} className="shrink-0 text-foreground-muted" />}
          {/* Words in another language are cut at their own end. */}
          <span className={`flex min-w-0 flex-1 gap-1 text-[14px] ${typing ? "font-medium text-mark" : waiting ? "font-medium text-heading" : "text-foreground-muted"}`}>
            {mine && <span className="shrink-0">{t("market.chat.you", { text: "" }).replace(/[\u2068\u2069]/g, "").trim()}</span>}
            <span dir="auto" className="min-w-0 truncate">
              {typing ? t("market.chat.typing") : said}
            </span>
          </span>
          {waiting && (
            <span aria-label={t("market.chat.unread", { count: chat.unread })} className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[11.5px] font-semibold text-on-brand">
              {chat.unread > 99 ? "99+" : chat.unread}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

/** On a phone the chat stands over the page, as tall as the keyboard leaves it, and the page under it stays still. */
function useWholeScreen(box: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 1023px)");
    const view = window.visualViewport;
    const root = document.documentElement;
    const fit = () => {
      root.style.overflow = phone.matches ? "hidden" : "";
      box.current?.style.setProperty("--seen", `${view?.height ?? window.innerHeight}px`);
      box.current?.style.setProperty("--from", `${view?.offsetTop ?? 0}px`);
    };
    fit();
    phone.addEventListener("change", fit);
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => {
      root.style.overflow = "";
      phone.removeEventListener("change", fit);
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
    };
  }, [box]);
}

function Conversation({ chatKey, hint, onBack }: { chatKey: string; hint: ChatSummary | null; onBack: () => void }) {
  const kit = useChatKit();
  const { t, side, web, city, notify } = kit;
  const times = useChatTimes();
  const looking = useLooking();
  const box = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useWholeScreen(box);
  const { failed, reload, chat, messages, block, more, earlier, loadEarlier, send, retry, setBlocked } = useChat({ t, notify }, side, chatKey, looking, city);
  const [opening] = useState(() => openingOf(chatKey));
  useEffect(() => opened(chatKey), [chatKey]);
  const [attached, setAttached] = useState<ChatAbout | null>(opening?.about ?? null);
  const [picking, setPicking] = useState<PickRequest | null>(null);
  const [dropping, setDropping] = useState(false);
  const shop = side === "buyer" ? chatKey : (kit.shop ?? "");

  useChatsShown(side, useMemo(() => [chatKey], [chatKey]), looking ? chatKey : null);
  const presence = usePresence();
  const reachable = !!chat && !block && !chat.closed;
  const online = reachable && presence.online.has(chatRef(side, chatKey));
  const typing = reachable && presence.typing.has(chatRef(side, chatKey));
  const name = chat || hint ? ((chat ?? hint)!.name ?? t("market.chat.buyer")) : (opening?.name ?? "");
  const seen = lastSeen(messages, side, chat?.seenAt ?? null);
  const started = messages.length > 0;

  const sendDraft = (draft: ChatDraft) => {
    tellTyping(false);
    send(draft);
    // The list hangs from its end: 0 is the latest message.
    scroller.current?.scrollTo({ top: 0 });
  };
  const sendFile = useSendFile(sendDraft);
  const suggest = useCallback((wish: ChatWish) => setPicking({ wish }), []);
  const latest = useRef(retry);
  useEffect(() => {
    latest.current = retry;
  });
  const again = useCallback((id: string) => latest.current(id), []);

  return (
    <section
      ref={box}
      aria-label={name}
      onDragOver={(event) => {
        if (!reachable || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setDropping(false)}
      onDrop={(event) => {
        if (!dropping) return;
        event.preventDefault();
        setDropping(false);
        void sendFile(event.dataTransfer.files[0]);
      }}
      className="relative flex min-w-0 flex-col overflow-hidden bg-canvas max-lg:fixed max-lg:inset-x-0 max-lg:top-[var(--from,0px)] max-lg:z-50 max-lg:h-[var(--seen,100dvh)] lg:max-xl:h-[var(--tall)] lg:max-xl:rounded-xl lg:max-xl:border lg:max-xl:border-line xl:min-h-0">
      <header className="flex min-h-[64px] shrink-0 items-center gap-1 border-b border-line bg-surface px-2 sm:px-3 xl:ps-4">
        <button type="button" onClick={onBack} aria-label={t("market.chat.title")} className="flex size-11 shrink-0 items-center justify-center rounded-full text-heading hover:bg-surface-muted xl:hidden">
          <ArrowRightIcon size={20} className="-scale-x-100 rtl:scale-x-100" />
        </button>
        <Person chat={chat} name={name} logoPath={(chat ?? hint)?.logoPath ?? null} named={chat || hint ? (chat ?? hint)!.name !== null : name !== ""} online={online} typing={typing} chatKey={chatKey} />
        {chat && <Options chatKey={chatKey} chat={chat} name={name} started={started} blocked={block === "me"} onBlock={(on) => setBlocked(name, on)} />}
      </header>

      {failed && !chat ? (
        <div role="alert" className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="max-w-[360px] text-[15px] text-foreground-muted">{t("market.chat.loadFailed")}</p>
          <button type="button" onClick={() => void reload()} className={`${SECONDARY} mt-4`}>
            {t("alerts.retry")}
          </button>
        </div>
      ) : !chat ? (
        <div aria-busy="true" className="flex flex-1 flex-col justify-end gap-4 p-4">
          <Skeleton className="h-11 w-3/5 !rounded-[20px]" />
          <Skeleton className="h-11 w-1/2 self-end !rounded-[20px]" />
          <Skeleton className="h-16 w-2/3 !rounded-[20px]" />
        </div>
      ) : started ? (
        // Hung from its end: the latest stays in view as messages come and the field grows.
        <div ref={scroller} tabIndex={0} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain outline-offset-[-3px]">
          <div className="px-4 pt-3 pb-1 sm:px-5">
            {more && (
              <p className="flex justify-center pb-3">
                {earlier === "loading" ? (
                  <span role="status" aria-label={t("market.chat.earlier")} className="flex h-10 items-center">
                    <TypingDots />
                  </span>
                ) : (
                  <button type="button" onClick={() => void loadEarlier()} className={`${SECONDARY} !min-h-10 px-4 text-[13.5px]`}>
                    {t("market.chat.earlier")}
                  </button>
                )}
              </p>
            )}
            <ol aria-live="polite" aria-relevant="additions">
              {messages.map((message, index) => (
                <Line key={message.id} day={index === 0 || !sameDay(messages[index - 1]!.at, message.at) ? times.day(message.at) : null}>
                  <Message message={message} name={name} shop={shop} last={endsGroup(message, messages[index + 1])} seen={message.id === seen} onRetry={again} onSuggest={suggest} />
                </Line>
              ))}
            </ol>
            {typing && (
              <p role="status" aria-label={t("market.chat.typingName", { name })} className="mb-3 flex h-[42px] w-fit items-center rounded-[20px] border border-line bg-surface px-4">
                <TypingDots />
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-8 text-center">
          <ChatAvatar name={chat.name} logoPath={chat.logoPath} size={72} online={online} />
          <h2 className="mt-4 text-[19px] font-semibold text-heading">{t("market.chat.startTitle", { shop: name })}</h2>
          <p className="mt-1.5 max-w-[400px] text-[15px] leading-relaxed text-pretty text-foreground-muted">{t("market.chat.emptySmart")}</p>
          <p className="mt-3 max-w-[400px] text-[13px] leading-relaxed text-pretty text-foreground-muted">{t("market.chat.startBody")}</p>
        </div>
      )}

      {chat && (
        <footer className="max-h-[65%] shrink-0 overflow-y-auto border-t border-line bg-canvas px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          {block || chat.closed ? (
            <div role="status" className="flex flex-col items-center gap-2 py-2 text-center text-[14px] text-foreground-muted">
              {block === "me" ? t("market.chat.blockedMe", { name }) : block === "them" ? t("market.chat.blockedThem", { name }) : t("market.chat.closed")}
              {block === "me" && (
                <button type="button" onClick={() => setBlocked(name, false)} className={SECONDARY}>
                  {t("market.chat.unblock", { name })}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {side === "shop" && <ReadyAnswers answers={messages.at(-1)?.from === "shop" ? [] : chat.answers} wish={openWish(messages)} shop={shop} onSend={sendDraft} />}
              <Composer shop={shop} chat={chat} about={attached} onAbout={setAttached} asks={side === "buyer" && (attached !== null || !started)} picking={picking} onPick={setPicking} onSend={sendDraft} />
            </div>
          )}
        </footer>
      )}
      {dropping && (
        <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-mark bg-highlight text-[16px] font-semibold text-heading">
          <PhotoIcon size={34} className="text-mark" />
          {web("drop")}
        </div>
      )}
    </section>
  );
}

/** A message, under its day when it opens one. */
const Line = ({ day, children }: { day: string | null; children: React.ReactNode }) => (
  <>
    {day && <li className="pt-1 pb-3 text-center text-[12.5px] font-medium text-foreground-muted">{day}</li>}
    {children}
  </>
);

/** Who it is with: there now, writing, or how soon the shop usually answers. */
function Person({ chat, name, logoPath, named, online, typing, chatKey }: { chat: ChatThread | null; name: string; logoPath: string | null; named: boolean; online: boolean; typing: boolean; chatKey: string }) {
  const { t, side, href } = useChatKit();
  const status = typing ? t("market.chat.typing") : online ? t("market.chat.online") : chat?.replies ? t(`market.chat.replies.${chat.replies}`) : t(side === "buyer" ? "market.chat.shopStatus" : "market.chat.buyerStatus");
  const inside = (
    <>
      <ChatAvatar name={named ? name : null} logoPath={logoPath} size={42} online={online} />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[16px] font-semibold text-heading">
          <bdi className="truncate">{name}</bdi>
          {chat?.verified && <VerifiedIcon size={16} className="shrink-0 text-mark" />}
        </span>
        <span aria-live="polite" className={`block truncate text-[13px] ${online || typing ? "font-medium text-mark" : "text-foreground-muted"}`}>
          {status}
        </span>
      </span>
    </>
  );
  const row = "flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1.5";
  if (!name)
    return (
      <span className={row}>
        <Skeleton className="size-[42px] !rounded-full" />
        <Skeleton className="h-4 w-32" />
      </span>
    );
  return side === "buyer" ? (
    <Link href={href(`/shops/${chatKey}`)} title={t("market.chat.seeShop")} className={`${row} -mx-1 px-1 hover:bg-surface-muted`}>
      {inside}
    </Link>
  ) : (
    <div className={row}>{inside}</div>
  );
}

function Options({ chatKey, chat, name, started, blocked, onBlock }: { chatKey: string; chat: ChatThread; name: string; started: boolean; blocked: boolean; onBlock: (on: boolean) => void }) {
  const { t, side, href, report } = useChatKit();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useCloseOutside(open, box, setOpen);
  const id = chat.id;
  // Nobody to report or block before a first message.
  const talked = id !== null && started;
  if (side === "shop" && !talked) return null;
  const item = "flex min-h-11 w-full items-center rounded-lg px-3 text-start text-[14.5px] hover:bg-surface-muted";
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" aria-label={t("market.chat.options")} title={t("market.chat.options")} aria-expanded={open} onClick={() => setOpen(!open)} className="flex size-11 items-center justify-center rounded-full text-heading hover:bg-surface-muted">
        <DotsIcon size={22} />
      </button>
      {open && (
        <div className={`${PANEL} end-0 w-[260px] p-1.5`}>
          {side === "buyer" && (
            <Link href={href(`/shops/${chatKey}`)} className={`${item} text-foreground`}>
              {t("market.chat.seeShop")}
            </Link>
          )}
          {talked && (
            <button type="button" onClick={run(() => report({ kind: "chat", subject: id, label: name }))} className={`${item} text-foreground`}>
              {t("market.chat.reportChat")}
            </button>
          )}
          {talked && (
            <button type="button" onClick={run(() => (blocked ? onBlock(false) : setAsking(true)))} className={`${item} ${blocked ? "text-foreground" : "text-danger"}`}>
              {t(blocked ? "market.chat.unblock" : "market.chat.block", { name })}
            </button>
          )}
        </div>
      )}
      <DialogFrame
        open={asking}
        onClose={() => setAsking(false)}
        closeLabel={t("market.chat.cancel")}
        title={t("market.chat.blockTitle", { name })}
        footer={
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setAsking(false)} className={`${SECONDARY} flex-1`}>
              {t("market.chat.cancel")}
            </button>
            <button
              type="button"
              onClick={() => {
                setAsking(false);
                onBlock(true);
              }}
              className={`${SECONDARY} flex-1 !text-danger`}>
              {t("market.chat.blockConfirm")}
            </button>
          </div>
        }>
        <p className="text-[15px] leading-relaxed text-foreground-muted">{t("market.chat.blockBody")}</p>
      </DialogFrame>
    </div>
  );
}
