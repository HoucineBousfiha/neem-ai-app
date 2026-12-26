// Copied from src/shared/live/client.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
import { io, type Socket } from "socket.io-client";

import { type ChatNews, type ChatView, type LiveChange, MAX_WATCHED, RENEW_EVERY_MS, TYPING_EVERY_MS, type WatchKey } from "./protocol.ts";

// One connection to the live server (PLAN.md 7.10), the same for the app and the website. It tells
// what changed; `null` means "anything may have": the connection was cut and is back. Nothing
// depends on it: without it, pages still read again when they open or come back into view.

type Listener = (change: LiveChange | null) => void;
type GetToken = () => Promise<string | null>;

/** A few notes of one action arrive together: told once. */
const GATHER_MS = 80;
/** Everyone on a product's page, or on a list, hears of it at the same moment: they don't all ask at once. */
const SPREAD_MS = 700;

const keyOf = (change: LiveChange) => `${change.scope}:${change.id ?? ""}|${change.what}`;

export type LiveClient = ReturnType<typeof createLiveClient>;

export function createLiveClient(url: string, connect: typeof io = io) {
  let socket: Socket | null = null;
  let getToken: GetToken = async () => null;
  let who: string | null = null;
  let wasConnected = false;
  let renew: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<Listener>();
  const chatListeners = new Set<(news: ChatNews | null) => void>();
  const views = new Set<ChatView>();
  let typedAt = 0;
  const watched = new Map<WatchKey, number>();
  let sending: ReturnType<typeof setTimeout> | undefined;
  const gathered = new Map<string, LiveChange>();
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const later = (ms: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
  };
  const tell = (change: LiveChange | null) => {
    for (const listener of listeners) {
      try {
        listener(change);
      } catch (err) {
        console.warn("[live] a listener failed:", err);
      }
    }
  };
  const heard = (change: LiveChange) => {
    const key = keyOf(change);
    if (gathered.has(key)) return;
    gathered.set(key, change);
    const crowd = change.scope === "product" || change.scope === "storefront" || change.scope === "catalog";
    later(GATHER_MS + (crowd ? Math.random() * SPREAD_MS : 0), () => {
      gathered.delete(key);
      tell(change);
    });
  };

  const token = () => (who ? getToken().catch(() => null) : Promise.resolve(null));
  const proveMyself = async () => {
    const [asked, proof] = [who, await token()];
    // Someone else signed in meanwhile: their own proof follows.
    if (asked === who && socket?.connected) socket.emit("auth", proof);
  };
  const keys = () => [...watched.keys()].slice(-MAX_WATCHED);
  const sendWatched = () => {
    clearTimeout(sending);
    sending = setTimeout(() => {
      if (socket?.connected) socket.emit("watch", keys());
    }, 50);
  };

  /** A list and the chat opened from it are both mounted: told as one. The latest one says whose side. */
  const sendViews = () => {
    const latest = [...views].at(-1);
    const same = [...views].filter((view) => view.side === latest?.side).reverse();
    if (socket?.connected) socket.emit("chats", latest ? { side: latest.side, keys: same.flatMap((view) => view.keys), open: same.find((view) => view.open)?.open ?? null } : null);
  };

  function start() {
    if (socket) return;
    // One long-lived connection, without the usual polling first: any number of servers can take it.
    socket = connect(url, { transports: ["websocket"], reconnectionDelayMax: 20_000, auth: (send) => void token().then((proof) => send({ token: proof, watch: keys() })) });
    socket.on("connect", () => {
      sendWatched();
      if (views.size > 0) sendViews();
      if (wasConnected) tell(null);
      wasConnected = true;
    });
    socket.on("changed", heard);
    socket.on("disconnect", () => chatListeners.forEach((listener) => listener(null)));
    socket.on("chat", (news: ChatNews) => chatListeners.forEach((listener) => listener(news)));
    renew = setInterval(() => {
      if (who) void proveMyself();
    }, RENEW_EVERY_MS);
  }

  function stop() {
    clearInterval(renew);
    clearTimeout(sending);
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    gathered.clear();
    socket?.removeAllListeners();
    for (const listener of chatListeners) listener(null);
    socket?.disconnect();
    socket = null;
  }

  return {
    /** Connects; after a `stop`, listeners hear `null` once back. */
    start,
    stop,
    /** Who is signed in. The connection follows, without being cut. */
    signedIn(userId: string | null, read: GetToken) {
      getToken = read;
      if (who === userId) return;
      who = userId;
      if (socket?.connected) void proveMyself();
    },
    listen(listener: Listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Who is there and who is typing, in the chats shown by `showChats`; `null` when the connection is cut. */
    listenChats(listener: (news: ChatNews | null) => void) {
      chatListeners.add(listener);
      return () => {
        chatListeners.delete(listener);
      };
    },
    /** The chats on screen, until the returned function runs. */
    showChats(view: ChatView) {
      views.add(view);
      sendViews();
      return () => {
        views.delete(view);
        sendViews();
      };
    },
    /** Said again while the person writes; `false` once they send or clear it. */
    typing(on: boolean) {
      const now = Date.now();
      if (on ? now - typedAt < TYPING_EVERY_MS : typedAt === 0) return;
      typedAt = on ? now : 0;
      if (socket?.connected) socket.emit("typing", on);
    },
    /** Follows a page's product, a shop or a guest's order, until the returned function runs. */
    watch(wanted: readonly WatchKey[]) {
      for (const key of wanted) {
        const count = watched.get(key) ?? 0;
        // The newest last: past the limit, the oldest are left out.
        watched.delete(key);
        watched.set(key, count + 1);
      }
      sendWatched();
      return () => {
        for (const key of wanted) {
          const count = (watched.get(key) ?? 1) - 1;
          if (count > 0) watched.set(key, count);
          else watched.delete(key);
        }
        sendWatched();
      };
    },
  };
}
