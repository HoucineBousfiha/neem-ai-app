import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";

import { Server, type Socket } from "socket.io";

import { CATALOG, type ChatNews, type ChatView, type LiveChange, PROOF_LASTS_MS, readChatView, readTopic, watchable } from "../../src/shared/live/protocol.ts";
import { placesChangedFor, type Places, privateRooms, watchRoom } from "./rooms.ts";

// The live server (PLAN.md 7.10). The API nudges it after a change; it takes the notes the database
// kept (`live_events`) and tells the rooms concerned. It holds no data and no database connection
// between nudges, so Neon can sleep. Losing it loses nothing: screens read again on their own.

export type LiveServerOptions = {
  /** What the API sends with a nudge. */
  secret: string;
  /** Browsers allowed to connect. The app sends none, or this server's own address. */
  origins: string[];
  /** The account a session token belongs to, or null. */
  verify: (token: string) => Promise<string | null>;
  /** The account's shop, and whether it is one of Neem's admins. */
  places: (userId: string) => Promise<Places>;
  /** The two sides of each chat this account may see (`buyer`, `shop` ids), but for blocked ones. A buyer's exists before its first message. */
  chats: (userId: string, view: ChatView) => Promise<ChatPlace[]>;
  /** Takes the topics noted since the last time. */
  take: () => Promise<string[]>;
  /** Looks for notes whose nudge never came, while someone is connected. 0: never. */
  sweepMs?: number;
  proofLastsMs?: number;
  goneAfterMs?: number;
  /** The catalog reaches every open list: told at most this often, the last change always. */
  catalogEveryMs?: number;
  log?: (message: string, err?: unknown) => void;
};

export type ChatPlace = { key: string; buyer: string; shop: string };

type Data = { chats: { wanted: ChatView | null;  side: ChatView["side"]; places: ChatPlace[]; open: ChatPlace | null; turn: number }; userId: string | null; until: number; turn: number; spent: number; since: number; watching: string[] };

/** Messages a client may send in ten seconds; more is a fault or an attack. */
const MAX_MESSAGES = 60;
const MESSAGE_WINDOW_MS = 10_000;
/** Gone only after a moment: a phone changing networks is back at once. */
const GONE_AFTER_MS = 4000;
const CATALOG_EVERY_MS = 2000;
/** Answers are quick: a nudge right after another waits for the first and runs once more. */
const MAX_CONNECTIONS = 20_000;

const sameSecret = (given: string, wanted: string) => {
  const [a, b] = [Buffer.from(given), Buffer.from(wanted)];
  return a.length === b.length && timingSafeEqual(a, b);
};

export function createLiveServer({ secret, origins, verify, places, chats, take, sweepMs = 60_000, proofLastsMs = PROOF_LASTS_MS, goneAfterMs = GONE_AFTER_MS, catalogEveryMs = CATALOG_EVERY_MS, log = () => {} }: LiveServerOptions) {
  if (secret.length < 16) throw new Error("REALTIME_SECRET must be at least 16 characters");

  const http = createServer((request, response) => {
    const answer = (status: number, body = "") => response.writeHead(status, { "Content-Type": "text/plain" }).end(body);
    // How many are connected, and how many of them as an account: no names.
    if (request.url === "/health") {
      const all = [...io.of("/").sockets.values()];
      return answer(200, JSON.stringify({ connected: all.length, signedIn: all.filter((socket) => socket.data.userId !== null).length }));
    }
    if (request.url !== "/nudge") return answer(404);
    if (request.method !== "POST") return answer(405);
    if (!sameSecret(request.headers.authorization ?? "", `Bearer ${secret}`)) return answer(401);
    request.resume();
    // The API doesn't wait for people to be told.
    answer(202);
    void collect();
  });

  const io = new Server<Record<string, (...args: never[]) => void>, Record<string, (...args: unknown[]) => void>, Record<string, never>, Data>(http, {
    transports: ["websocket"],
    serveClient: false,
    maxHttpBufferSize: 32_768,
    // Browsers don't guard WebSockets by origin themselves.
    allowRequest: (request: IncomingMessage, decide) => {
      const origin = request.headers.origin;
      // A phone's WebSocket gives the address it connects to.
      const allowed = !origin || origins.includes(origin) || origin.replace(/^https?:\/\//, "") === request.headers.host;
      decide(allowed && io.engine.clientsCount < MAX_CONNECTIONS ? null : "refused", allowed);
    },
  });

  let collecting = false;
  let again = false;
  /** Takes what was noted and tells it. Nudged meanwhile: once more after. */
  async function collect(): Promise<void> {
    if (collecting) {
      again = true;
      return;
    }
    collecting = true;
    try {
      do {
        again = false;
        tell(await take());
      } while (again);
    } catch (err) {
      log("reading the notes failed", err);
    } finally {
      collecting = false;
    }
  }

  let catalogAt = 0;
  let catalogTimer: ReturnType<typeof setTimeout> | undefined;
  function tellCatalog(change: LiveChange) {
    catalogTimer ??= setTimeout(
      () => {
        catalogTimer = undefined;
        catalogAt = Date.now();
        io.to(CATALOG).emit("changed", change);
      },
      Math.max(0, catalogAt + catalogEveryMs - Date.now()),
    );
  }

  function tell(topics: readonly string[]) {
    for (const topic of new Set(topics)) {
      const read = readTopic(topic);
      if (!read) continue;
      if (read.room === CATALOG) {
        tellCatalog(read.change);
        continue;
      }
      io.to(read.room).emit("changed", read.change);
      const moved = placesChangedFor(topic);
      if (moved) for (const id of io.sockets.adapter.rooms.get(`user:${moved}`) ?? []) void placeAgain(io.sockets.sockets.get(id) as Connection | undefined);
    }
  }

  type Connection = Socket<never, Record<string, (...args: unknown[]) => void>, Record<string, never>, Data>;

  const leavePrivate = (socket: Connection) => {
    for (const room of socket.rooms) if (/^(user|shop|near|pair):|^admin$/.test(room)) void socket.leave(room);
    Object.assign(socket.data.chats, { places: [], open: null, turn: socket.data.chats.turn + 1 });
  };

  // ── Chats: who is there, and who is typing ──
  /** The other side of a chat, as the room it is in while Neem is open. */
  const otherSide = (side: ChatView["side"], place: ChatPlace) => (side === "buyer" ? `shop:${place.shop}` : `user:${place.buyer}`);
  /** Whoever has this chat open, on one side. */
  const pairRoom = ({ buyer, shop }: ChatPlace, side: ChatView["side"]) => `pair:${buyer}:${shop}:${side}`;
  const isHere = (room: string) => (io.sockets.adapter.rooms.get(room)?.size ?? 0) > 0;
  const tellChat = (socket: Connection, news: ChatNews) => void (socket as unknown as { emit: (event: string, news: ChatNews) => void }).emit("chat", news);

  /** What a client shows of its chats; asked again once it is known who it is, or its shop changes. */
  async function showChats(socket: Connection, view: ChatView | null) {
    socket.data.chats.wanted = view;
    const userId = socket.data.userId;
    const turn = ++socket.data.chats.turn;
    let found: ChatPlace[] = [];
    try {
      if (view && userId) found = await chats(userId, view);
    } catch (err) {
      log("reading an account's chats failed", err);
    }
    if (turn !== socket.data.chats.turn || !socket.connected || socket.data.userId !== userId) return;
    for (const room of socket.rooms) if (/^(near|pair):/.test(room)) void socket.leave(room);
    if (!view) return void Object.assign(socket.data.chats, { places: [], open: null });
    const open = found.find((place) => place.key === view.open) ?? null;
    Object.assign(socket.data.chats, { side: view.side, places: found, open });
    void socket.join([...found.map((place) => `near:${otherSide(view.side, place)}`), ...(open ? [pairRoom(open, view.side)] : [])]);
    for (const place of found) tellChat(socket, { side: view.side, key: place.key, online: isHere(otherSide(view.side, place)) });
  }

  /** Someone arrived, or left for good: whoever shows a chat with them sees it. */
  const leaving = new Map<string, ReturnType<typeof setTimeout>>();
  const tellPresence = (room: string, online: boolean) => {
    for (const id of io.sockets.adapter.rooms.get(`near:${room}`) ?? []) {
      const socket = io.sockets.sockets.get(id) as Connection | undefined;
      if (!socket) continue;
      const { side, places: shown } = socket.data.chats;
      for (const place of shown) if (otherSide(side, place) === room) tellChat(socket, { side, key: place.key, online });
    }
  };
  const isPerson = (room: string) => /^(user|shop):/.test(room);
  io.sockets.adapter.on("create-room", (room: string) => {
    if (!isPerson(room)) return;
    const timer = leaving.get(room);
    clearTimeout(timer);
    // Back before anyone was told: nothing changed.
    if (!leaving.delete(room)) queueMicrotask(() => tellPresence(room, true));
  });
  io.sockets.adapter.on("delete-room", (room: string) => {
    if (!isPerson(room)) return;
    leaving.set(
      room,
      setTimeout(() => {
        leaving.delete(room);
        tellPresence(room, false);
      }, goneAfterMs),
    );
  });

  function typing(socket: Connection, on: unknown) {
    const { side, open } = socket.data.chats;
    if (!open || !socket.data.userId) return;
    const other = side === "buyer" ? "shop" : "buyer";
    for (const id of io.sockets.adapter.rooms.get(pairRoom(open, other)) ?? []) {
      const theirs = io.sockets.sockets.get(id) as Connection | undefined;
      if (theirs?.data.chats.open) tellChat(theirs, { side: other, key: theirs.data.chats.open.key, typing: on === true });
    }
  }

  async function identify(socket: Connection, token: unknown) {
    const turn = ++socket.data.turn;
    let userId: string | null = null;
    try {
      userId = typeof token === "string" && token.length < 8192 ? await verify(token) : null;
    } catch (err) {
      log("checking a sign-in failed", err);
    }
    if (turn !== socket.data.turn || !socket.connected) return;
    if (userId !== socket.data.userId) leavePrivate(socket);
    socket.data.userId = userId;
    socket.data.until = userId ? Date.now() + proofLastsMs : 0;
    if (!userId) return leavePrivate(socket);
    // Their own things first: the shop and the dashboard need a look at the database.
    await socket.join(`user:${userId}`);
    await placeAgain(socket);
  }

  /** Joined a team, left it, became an admin: the rooms follow. */
  async function placeAgain(socket: Connection | undefined) {
    const userId = socket?.data.userId;
    if (!socket || !userId) return;
    let found: Places;
    try {
      found = await places(userId);
    } catch (err) {
      log("reading an account's places failed", err);
      return;
    }
    if (socket.data.userId !== userId || !socket.connected) return;
    const wanted = new Set(privateRooms(userId, found));
    for (const room of socket.rooms) if (/^(user|shop):|^admin$/.test(room) && !wanted.has(room)) void socket.leave(room);
    await socket.join([...wanted]);
    if (socket.data.chats.wanted) await showChats(socket, socket.data.chats.wanted);
  }

  function follow(socket: Connection, keys: unknown) {
    const wanted = watchable(keys).map(watchRoom);
    for (const room of socket.data.watching) if (!wanted.includes(room)) void socket.leave(room);
    socket.data.watching = wanted;
    void socket.join(wanted);
  }

  io.on("connection", (raw) => {
    const socket = raw as unknown as Connection;
    Object.assign(socket.data, { userId: null, until: 0, turn: 0, spent: 0, since: Date.now(), watching: [], chats: { wanted: null, side: "buyer", places: [], open: null, turn: 0 } } satisfies Data);
    socket.use((_event, next) => {
      const now = Date.now();
      if (now - socket.data.since > MESSAGE_WINDOW_MS) Object.assign(socket.data, { since: now, spent: 0 });
      if (++socket.data.spent > MAX_MESSAGES) return void socket.disconnect(true);
      next();
    });
    const listen = socket as unknown as { on: (event: string, run: (value: unknown) => void) => void };
    listen.on("auth", (token) => void identify(socket, token));
    listen.on("watch", (keys) => follow(socket, keys));
    listen.on("chats", (view) => void showChats(socket, readChatView(view)));
    listen.on("typing", (on) => typing(socket, on));
    const { token, watch } = (socket.handshake.auth ?? {}) as { token?: unknown; watch?: unknown };
    follow(socket, watch);
    if (token) void identify(socket, token);
  });

  // A sign-in not proven again (signed out elsewhere, a phone asleep): from now on a guest.
  const expiry = setInterval(
    () => {
      for (const raw of io.sockets.sockets.values()) {
        const socket = raw as unknown as Connection;
        if (!socket.data.userId || socket.data.until > Date.now()) continue;
        socket.data.userId = null;
        leavePrivate(socket);
      }
    },
    Math.min(30_000, proofLastsMs),
  );
  const sweep = sweepMs > 0 ? setInterval(() => void (io.engine.clientsCount > 0 && collect()), sweepMs) : null;

  return {
    listen: (port: number) =>
      new Promise<number>((resolve) => {
        http.listen(port, () => {
          const address = http.address();
          resolve(typeof address === "object" && address ? address.port : port);
        });
      }),
    collect,
    close: async () => {
      clearInterval(expiry);
      clearTimeout(catalogTimer);
      for (const timer of leaving.values()) clearTimeout(timer);
      if (sweep) clearInterval(sweep);
      await io.close();
    },
  };
}
