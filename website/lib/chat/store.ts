"use client";

import { useAuth } from "@clerk/nextjs";
import {
  aboutRef,
  type ChatAbout,
  type ChatBlock,
  type ChatContent,
  type ChatMessage,
  type ChatSending,
  type ChatSide,
  type ChatSummary,
  type ChatThread,
  keptMessages,
  type PendingMessage,
  shownMessages,
} from "@neem/marketplace";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { ApiError, twice } from "@/lib/market/api";
import { accountFetch, refreshResources, useResource } from "@/lib/market/resource";
import type { T } from "@/lib/market/t";
import { uploadFile } from "@/lib/seller/photos";

// Chats with shops on the website (PLAN.md 7.12), as in the app (src/lib/marketplace/chats.ts): a
// buyer's by the shop's slug, a shop's by the chat's id. A message shows at once and is sent behind,
// in the order it was written; one that fails stays in the chat with a way to try again.

export const chatsPath = (side: ChatSide) => (side === "buyer" ? "chats" : "my-shop/chats");
const chatPath = (side: ChatSide, key: string) => `${chatsPath(side)}/${encodeURIComponent(key)}`;

/** How the page tells what happened, in its own words. */
export type ChatTell = { t: T; notify: (notice: { id: string; tone: "good" | "bad" | "warning" | "info"; title: string; body?: string; action?: { label: string; run: () => void } }) => void };

/** What a page asked to talk about, kept until its chat opens; its name shows while the chat loads. */
type Opening = { name: string; about: ChatAbout | null };
const openings = new Map<string, Opening>();
export const askAbout = (shop: { slug: string; name: string }, about: ChatAbout | null) => void openings.set(shop.slug, { name: shop.name, about });
export const openingOf = (key: string) => openings.get(key) ?? null;
export const opened = (key: string) => void openings.delete(key);

type Pending = PendingMessage & { chat: string; retry: () => void };
type Store = { pending: readonly Pending[]; readTo: ReadonlyMap<string, string>; blocks: ReadonlyMap<string, boolean> };
const EMPTY: Store = { pending: [], readTo: new Map(), blocks: new Map() };
let store = EMPTY;
const listeners = new Set<() => void>();
const set = (next: Partial<Store>) => {
  store = { ...store, ...next };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const useStore = () =>
  useSyncExternalStore(
    subscribe,
    () => store,
    () => EMPTY,
  );
const chatId = (userId: string | null | undefined, side: ChatSide, key: string) => `${userId ?? ""}|${side}|${key}`;

/** The conversations of one side, the latest first, and how many messages wait in all. */
export function useChats(side: ChatSide, enabled = true) {
  const { userId } = useAuth();
  const list = useResource<{ chats: ChatSummary[] }>(enabled ? chatsPath(side) : null);
  const { readTo } = useStore();
  const data = list.data?.chats;
  const chats = useMemo(
    () =>
      data?.map((chat): ChatSummary => {
        const read = readTo.get(chatId(userId, side, chat.key));
        return read && chat.last.at <= read ? { ...chat, unread: 0 } : chat;
      }) ?? null,
    [data, readTo, userId, side],
  );
  return { list, chats, unread: chats?.reduce((sum, chat) => sum + chat.unread, 0) ?? 0 };
}

const queues = new Map<string, Promise<void>>();
/** Chats on screen now: what fails there shows there, with no notice. */
const onScreen = new Set<string>();
const mark = (id: string, state: PendingMessage["state"]) => set({ pending: store.pending.map((message) => (message.id === id ? { ...message, state } : message)) });

export type ChatDraft = {
  text?: string;
  about?: ChatAbout | null;
  content?: ChatContent | null;
  sending?: Exclude<ChatSending, { fileId: string }>;
  file?: { kind: "photo" | "file"; blob: Blob; url: string; name: string };
};

// A photo keeps the address it first showed with: this computer's own copy, or the first signed one.
const shownPhotos = new Map<string, string>();
export function photoShown(id: string, url: string | null) {
  if (!shownPhotos.has(id) && url) shownPhotos.set(id, url);
  return shownPhotos.get(id) ?? url;
}
export const photoLost = (id: string) => void shownPhotos.delete(id);

const REFUSED: Record<string, string> = { file: "chatFile", answer: "chatAnswerGone", not_sold: "chatNotSold" };

function sendSoon({ t, notify }: ChatTell, city: string | null, userId: string, side: ChatSide, key: string, { text = "", about = null, content = null, sending = { kind: "text" }, file }: ChatDraft) {
  const id = crypto.randomUUID();
  if (file?.kind === "photo") shownPhotos.set(id, file.url);
  // Uploaded once, whatever happens to the message after.
  let fileId: string | null = null;
  const body = async () => {
    if (!file) return sending;
    fileId ??= await uploadFile(accountFetch, file.blob, file.kind === "photo" ? "chat.jpg" : "chat.pdf", "uploads/auth?for=chat");
    return { kind: file.kind, fileId, name: file.name };
  };
  const chat = chatId(userId, side, key);
  const send = () => {
    mark(id, "sending");
    const turn = (queues.get(chat) ?? Promise.resolve()).then(async () => {
      try {
        await twice(async () => accountFetch(chatPath(side, key), { method: "POST", json: { id, text, ...aboutRef(about), ...(await body()), ...(side === "buyer" && { city }) } }));
        await refreshResources(chatsPath(side));
      } catch (err) {
        const code = err instanceof ApiError ? err.code : null;
        const refused = REFUSED[code === "not_sold" ? code : code !== "invalid_message" ? "" : file ? "file" : sending.kind];
        if (refused) {
          set({ pending: store.pending.filter((message) => message.id !== id) });
          notify({ id: "chat", tone: "warning", title: t(`alerts.${refused}`), body: t(`alerts.${refused}Body`) });
          return void refreshResources(chatPath(side, key));
        }
        mark(id, "failed");
        if (code === "too_many" || code === "read_limit") return notify({ id: "chat", tone: "warning", title: t("alerts.chatTooMany"), body: t("alerts.chatTooManyBody") });
        // Blocked or closed meanwhile: the chat says so in place of the message field.
        if (code === "blocked" || code === "closed") return void refreshResources(chatPath(side, key));
        if (!onScreen.has(chat)) notify({ id: "chat", tone: "bad", title: t("alerts.chatNotSent"), ...(text && { body: text }), action: { label: t("alerts.retry"), run: send } });
      }
    });
    queues.set(chat, turn);
  };
  set({ pending: [...store.pending, { id, chat, from: side, text, about, content, at: new Date().toISOString(), removed: false, state: "sending", retry: send }] });
  send();
}

async function blockSoon(tell: ChatTell, chat: string, side: ChatSide, key: string, name: string, on: boolean) {
  const { t, notify } = tell;
  set({ blocks: new Map(store.blocks).set(chat, on) });
  const id = `chat-block:${chat}`;
  notify({ id, tone: "good", title: t(on ? "alerts.chatBlocked" : "alerts.chatUnblocked", { name }) });
  try {
    await twice(() => accountFetch(chatPath(side, key), { method: "PATCH", json: { blocked: on } }));
    await refreshResources(chatsPath(side));
  } catch (err) {
    notify({
      id,
      tone: "bad",
      title: t("alerts.chatBlockFailed"),
      body: t(err instanceof ApiError ? "alerts.failedBody" : "alerts.offlineBody"),
      action: { label: t("alerts.retry"), run: () => void blockSoon(tell, chat, side, key, name, on) },
    });
  }
  const blocks = new Map(store.blocks);
  blocks.delete(chat);
  set({ blocks });
}

type Kept = { data: ChatThread; messages: ChatMessage[]; more: boolean };

/** One chat: what was said, what is on its way, and what can be done. `visible` while it is looked at: what shows is read. */
export function useChat(tell: ChatTell, side: ChatSide, key: string, visible: boolean, city: string | null) {
  const { userId } = useAuth();
  const resource = useResource<ChatThread>(chatPath(side, key));
  const { pending, blocks } = useStore();
  const chat = chatId(userId, side, key);
  const data = resource.data ?? null;

  // Each read brings the latest page only: what came before it, once shown, stays.
  const [kept, setKept] = useState<Kept | null>(null);
  if (data && kept?.data !== data) {
    const next = keptMessages(kept?.messages ?? [], data.messages, data.more);
    setKept({ data, messages: next.messages, more: kept && kept.messages.length > 0 && !next.restarted ? kept.more : data.more });
  }
  const messages = useMemo(() => shownMessages(kept?.messages ?? [], [], pending.filter((message) => message.chat === chat)), [kept, pending, chat]);

  // Those the server has are no longer on their way.
  useEffect(() => {
    const known = new Set(kept?.messages.map((message) => message.id));
    if (store.pending.some((message) => known.has(message.id))) set({ pending: store.pending.filter((message) => !known.has(message.id)) });
  }, [kept]);

  useEffect(() => {
    if (!visible) return;
    onScreen.add(chat);
    return () => void onScreen.delete(chat);
  }, [visible, chat]);

  const theirs = kept?.messages.findLast((message) => message.from !== side)?.at ?? null;
  useEffect(() => {
    if (!visible || !theirs || (store.readTo.get(chat) ?? "") >= theirs) return;
    set({ readTo: new Map(store.readTo).set(chat, theirs) });
    accountFetch(chatPath(side, key), { method: "PATCH", json: { read: true } }).then(
      () => refreshResources(chatsPath(side), "notifications"),
      () => {
        // Not told: the next look at the chat tells it.
        const readTo = new Map(store.readTo);
        readTo.delete(chat);
        set({ readTo });
      },
    );
  }, [visible, theirs, chat, side, key]);

  const [earlier, setEarlier] = useState<"idle" | "loading" | "failed">("idle");
  const busy = useRef(false);
  const oldest = kept?.messages[0]?.id;
  const more = kept?.more ?? false;
  const loadEarlier = useCallback(async () => {
    if (!oldest || !more || busy.current) return;
    busy.current = true;
    setEarlier("loading");
    try {
      const page = await accountFetch<ChatThread>(`${chatPath(side, key)}?before=${oldest}`);
      setKept((now) => now && { ...now, messages: shownMessages(page.messages, now.messages, []), more: page.more });
      setEarlier("idle");
    } catch {
      setEarlier("failed");
    }
    busy.current = false;
  }, [side, key, oldest, more]);

  const blocking = blocks.get(chat);
  const block: ChatBlock = blocking === undefined ? (data?.block ?? null) : blocking ? "me" : data?.block === "me" ? null : (data?.block ?? null);
  return {
    failed: resource.status === "error",
    reload: resource.reload,
    chat: data,
    messages,
    block,
    more,
    earlier,
    loadEarlier,
    send: (draft: ChatDraft) => {
      if (userId) sendSoon(tell, city, userId, side, key, draft);
    },
    retry: (id: string) => store.pending.find((message) => message.id === id)?.retry(),
    setBlocked: (name: string, on: boolean) => void blockSoon(tell, chat, side, key, name, on),
  };
}
