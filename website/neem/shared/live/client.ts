// Copied from src/shared/live/client.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
import { io, type Socket } from "socket.io-client";

import { type LiveChange, MAX_WATCHED, RENEW_EVERY_MS, type WatchKey } from "./protocol.ts";

// One connection to the live server (PLAN.md 7.10), the same for the app and the website. It tells
// what changed; `null` means "anything may have": the connection was cut and is back. Nothing
// depends on it: without it, pages still read again when they open or come back into view.

type Listener = (change: LiveChange | null) => void;
type GetToken = () => Promise<string | null>;

/** A few notes of one action arrive together: told once. */
const GATHER_MS = 80;
/** Everyone on a product's page hears of it at the same moment: they don't all ask at once. */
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
    const crowd = change.scope === "product" || change.scope === "storefront";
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

  function start() {
    if (socket) return;
    // One long-lived connection, without the usual polling first: any number of servers can take it.
    socket = connect(url, { transports: ["websocket"], reconnectionDelayMax: 20_000, auth: (send) => void token().then((proof) => send({ token: proof, watch: keys() })) });
    socket.on("connect", () => {
      sendWatched();
      if (wasConnected) tell(null);
      wasConnected = true;
    });
    socket.on("changed", heard);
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
