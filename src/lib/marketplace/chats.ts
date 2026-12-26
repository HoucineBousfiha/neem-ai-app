import { useAuth } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";
import { randomUUID } from "expo-crypto";
import { type Href, router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import i18n from "@/i18n";
import { alerts } from "@/lib/alerts";
import { ApiError, useApi } from "@/lib/api";
import type { ChatResponse, ChatsResponse } from "@/lib/server/marketplace/chat-routes";
import { uploadPrivateFile } from "@/lib/simulation-client";
import { aboutRef, type ChatAbout, type ChatBlock, type ChatContent, type ChatMessage, type ChatSending, type ChatSide, type ChatSummary, keptMessages, type PendingMessage, shownMessages } from "@/shared/marketplace";

import { refreshCatalog, useCatalog } from "./catalog";
import { marketCity } from "./city";

// Chats with shops (PLAN.md 7.12), from both sides: a buyer's by the shop's slug, a shop's by the
// chat's id. A message shows at once and is sent behind (rule 6), in the order it was written; one
// that fails stays in the chat with a way to try again.

type Api = ReturnType<typeof useApi>;

const listPath = (side: ChatSide) => (side === "buyer" ? "/api/chats" : "/api/my-shop/chats") as `/api/${string}`;
const chatPath = (side: ChatSide, key: string) => `${listPath(side)}/${encodeURIComponent(key)}` as `/api/${string}`;

export const chatsHref = (side: ChatSide) => (side === "buyer" ? "/messages" : "/my-shop/messages") as Href;
/** `name` shows while the chat loads. */
export const chatHref = (side: ChatSide, key: string, name?: string) =>
  (side === "buyer" ? { pathname: "/messages/[shop]", params: { shop: key, name } } : { pathname: "/my-shop/messages/[id]", params: { id: key, name } }) as unknown as Href;

/** Opens the chat with a shop, about a product or an order. Its name shows while the chat loads. */
export function openShopChat(shop: { slug: string; name: string }, about: ChatAbout | null = null) {
  router.push({ pathname: "/messages/[shop]", params: { shop: shop.slug, name: shop.name, ...(about && { about: JSON.stringify(about) }) } } as unknown as Href);
}

/** What the page that opened the chat was about, read back from its address. */
export function aboutParam(value: string | undefined): ChatAbout | null {
  try {
    const about = JSON.parse(value ?? "null") as ChatAbout | null;
    if (about?.kind === "order") return typeof about.number === "string" ? about : null;
    return about?.kind === "product" && typeof about.slug === "string" && typeof about.name === "string" ? about : null;
  } catch {
    return null;
  }
}

/** `user` keeps one account's messages from ever showing in another's. */
type Pending = PendingMessage & { chat: string; retry: () => void };
type Store = {
  pending: readonly Pending[];
  /** Up to when each chat was read here, before the server's own count follows. */
  readTo: ReadonlyMap<string, string>;
  /** Blocks and unblocks on their way. */
  blocks: ReadonlyMap<string, boolean>;
};
let store: Store = { pending: [], readTo: new Map(), blocks: new Map() };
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
const useStore = () => useSyncExternalStore(subscribe, () => store);
const chatId = (userId: string | null | undefined, side: ChatSide, key: string) => `${userId ?? ""}|${side}|${key}`;

/** The conversations of one side, the latest first, and how many messages wait in all. */
export function useChats(side: ChatSide, enabled = true) {
  const { userId } = useAuth();
  const { state, refresh } = useCatalog<ChatsResponse>(enabled && userId ? listPath(side) : null);
  const { readTo } = useStore();
  const data = state.status === "ready" ? state.data.chats : null;
  const chats = useMemo(
    () =>
      data?.map((chat): ChatSummary => {
        const read = readTo.get(chatId(userId, side, chat.key));
        return read && chat.last.at <= read ? { ...chat, unread: 0 } : chat;
      }) ?? null,
    [data, readTo, userId, side],
  );
  return { state, chats, unread: chats?.reduce((sum, chat) => sum + chat.unread, 0) ?? 0, refresh };
}

// Messages leave one after the other in each chat, so they arrive in the order they were written.
const queues = new Map<string, Promise<void>>();
/** Chats on screen now: what fails there shows there, with no alert. */
const onScreen = new Set<string>();

const mark = (id: string, state: PendingMessage["state"]) => set({ pending: store.pending.map((message) => (message.id === id ? { ...message, state } : message)) });

/** Twice when no answer came; a refusal is final. */
async function twice(attempt: () => Promise<unknown>) {
  try {
    await attempt();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await attempt();
  }
}

const report = (err: unknown) => {
  if (!(err instanceof TypeError)) Sentry.captureException(err, { tags: { area: "chat" } });
};

/** What is sent: words, and what comes with them. A photo or a PDF is still on the phone. */
export type ChatDraft = {
  text?: string;
  about?: ChatAbout | null;
  content?: ChatContent | null;
  sending?: Exclude<ChatSending, { fileId: string }>;
  file?: { kind: "photo" | "file"; uri: string; name: string };
};

// Photos sent from here stay the phone's own copy, so they never load again under the eye.
const ownPhotos = new Map<string, string>();
export const ownPhoto = (id: string) => ownPhotos.get(id);

/** Refused for good: it leaves the chat, and an alert says why. */
const REFUSED: Record<string, { title: "alerts.chatFile" | "alerts.chatAnswerGone" | "alerts.chatNotSold"; message: "alerts.chatFileBody" | "alerts.chatAnswerGoneBody" | "alerts.chatNotSoldBody" }> = {
  file: { title: "alerts.chatFile", message: "alerts.chatFileBody" },
  answer: { title: "alerts.chatAnswerGone", message: "alerts.chatAnswerGoneBody" },
  not_sold: { title: "alerts.chatNotSold", message: "alerts.chatNotSoldBody" },
};

function sendSoon(api: Api, userId: string, side: ChatSide, key: string, { text = "", about = null, content = null, sending = { kind: "text" }, file }: ChatDraft) {
  const id = randomUUID();
  if (file?.kind === "photo") ownPhotos.set(id, file.uri);
  // Uploaded once, whatever happens to the message after.
  let fileId: string | null = null;
  const body = async () => {
    if (!file) return sending;
    fileId ??= await uploadPrivateFile(api, file.uri, file.kind === "photo" ? "chat.jpg" : "chat.pdf", true);
    return { kind: file.kind, fileId, name: file.name };
  };
  const chat = chatId(userId, side, key);
  const send = () => {
    mark(id, "sending");
    const turn = (queues.get(chat) ?? Promise.resolve()).then(async () => {
      try {
        await twice(async () => {
          const json = { id, text, ...aboutRef(about), ...(await body()), ...(side === "buyer" && { city: marketCity() }) };
          return api(chatPath(side, key), { method: "POST", json });
        });
        await refreshCatalog(api, [chatPath(side, key), listPath(side)]);
      } catch (err) {
        const code = err instanceof ApiError ? err.code : null;
        const refused = REFUSED[code === "not_sold" ? code : code !== "invalid_message" ? "" : file ? "file" : sending.kind];
        if (refused) {
          set({ pending: store.pending.filter((message) => message.id !== id) });
          alerts.warning({ id: "chat", title: i18n.t(refused.title), message: i18n.t(refused.message) });
          return refreshCatalog(api, [chatPath(side, key)]);
        }
        mark(id, "failed");
        if (code === "too_many" || code === "read_limit") {
          alerts.warning({ id: "chat", title: i18n.t("alerts.chatTooMany"), message: i18n.t("alerts.chatTooManyBody") });
          return;
        }
        // Blocked or closed meanwhile: the chat says so in place of the message field.
        if (code === "blocked" || code === "closed") return refreshCatalog(api, [chatPath(side, key)]);
        report(err);
        if (!onScreen.has(chat)) alerts.error({ id: "chat", title: i18n.t("alerts.chatNotSent"), ...(text && { message: text }), action: { label: i18n.t("alerts.retry"), onPress: send } });
      }
    });
    queues.set(chat, turn);
  };
  set({ pending: [...store.pending, { id, chat, from: side, text, about, content, at: new Date().toISOString(), removed: false, state: "sending", retry: send }] });
  send();
}

async function blockSoon(api: Api, chat: string, side: ChatSide, key: string, name: string, on: boolean) {
  set({ blocks: new Map(store.blocks).set(chat, on) });
  const id = `chat-block:${chat}`;
  alerts.success({ id, title: i18n.t(on ? "alerts.chatBlocked" : "alerts.chatUnblocked", { name }) });
  try {
    await twice(() => api(chatPath(side, key), { method: "PATCH", json: { blocked: on } }));
    await refreshCatalog(api, [chatPath(side, key), listPath(side)]);
  } catch (err) {
    report(err);
    alerts.error({
      id,
      title: i18n.t("alerts.chatBlockFailed"),
      message: i18n.t(err instanceof TypeError ? "alerts.offlineBody" : "alerts.failedBody"),
      action: { label: i18n.t("alerts.retry"), onPress: () => void blockSoon(api, chat, side, key, name, on) },
    });
  }
  const blocks = new Map(store.blocks);
  blocks.delete(chat);
  set({ blocks });
}

type Kept = { data: ChatResponse; messages: ChatMessage[]; more: boolean };

/** One chat: what was said, what is on its way, and what can be done. `visible` while it is on screen: what shows is read. */
export function useChat(side: ChatSide, key: string, visible: boolean) {
  const api = useApi();
  const { userId } = useAuth();
  const { state } = useCatalog<ChatResponse>(userId ? chatPath(side, key) : null);
  const { pending, blocks } = useStore();
  const chat = chatId(userId, side, key);
  const data = state.status === "ready" ? state.data : null;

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
    api(chatPath(side, key), { method: "PATCH", json: { read: true } }).then(
      () => refreshCatalog(api, [listPath(side)]),
      () => {
        // Not told: the next look at the chat tells it.
        const readTo = new Map(store.readTo);
        readTo.delete(chat);
        set({ readTo });
      },
    );
  }, [api, visible, theirs, chat, side, key]);

  const [earlier, setEarlier] = useState<"idle" | "loading" | "failed">("idle");
  const busy = useRef(false);
  const oldest = kept?.messages[0]?.id;
  const more = kept?.more ?? false;
  const loadEarlier = useCallback(async () => {
    if (!oldest || !more || busy.current) return;
    busy.current = true;
    setEarlier("loading");
    try {
      const page = (await (await api(`${chatPath(side, key)}?before=${oldest}`)).json()) as ChatResponse;
      setKept((now) => now && { ...now, messages: shownMessages(page.messages, now.messages, []), more: page.more });
      setEarlier("idle");
    } catch {
      setEarlier("failed");
    }
    busy.current = false;
  }, [api, side, key, oldest, more]);

  const blocking = blocks.get(chat);
  const block: ChatBlock = blocking === undefined ? (data?.block ?? null) : blocking ? "me" : data?.block === "me" ? null : (data?.block ?? null);

  return {
    state,
    chat: data,
    messages,
    block,
    more,
    earlier,
    loadEarlier,
    send: (draft: ChatDraft) => userId && sendSoon(api, userId, side, key, draft),
    retry: (id: string) => store.pending.find((message) => message.id === id)?.retry(),
    setBlocked: (name: string, on: boolean) => void blockSoon(api, chat, side, key, name, on),
  };
}
