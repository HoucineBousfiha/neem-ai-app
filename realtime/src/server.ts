import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";

import { Server, type Socket } from "socket.io";

import { PROOF_LASTS_MS, readTopic, watchable } from "../../src/shared/live/protocol.ts";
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
  /** Takes the topics noted since the last time. */
  take: () => Promise<string[]>;
  /** Looks for notes whose nudge never came, while someone is connected. 0: never. */
  sweepMs?: number;
  proofLastsMs?: number;
  log?: (message: string, err?: unknown) => void;
};

type Data = { userId: string | null; until: number; turn: number; spent: number; since: number; watching: string[] };

/** Messages a client may send in ten seconds; more is a fault or an attack. */
const MAX_MESSAGES = 60;
const MESSAGE_WINDOW_MS = 10_000;
/** Answers are quick: a nudge right after another waits for the first and runs once more. */
const MAX_CONNECTIONS = 20_000;

const sameSecret = (given: string, wanted: string) => {
  const [a, b] = [Buffer.from(given), Buffer.from(wanted)];
  return a.length === b.length && timingSafeEqual(a, b);
};

export function createLiveServer({ secret, origins, verify, places, take, sweepMs = 60_000, proofLastsMs = PROOF_LASTS_MS, log = () => {} }: LiveServerOptions) {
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

  function tell(topics: readonly string[]) {
    for (const topic of new Set(topics)) {
      const read = readTopic(topic);
      if (!read) continue;
      io.to(read.room).emit("changed", read.change);
      const moved = placesChangedFor(topic);
      if (moved) for (const id of io.sockets.adapter.rooms.get(`user:${moved}`) ?? []) void placeAgain(io.sockets.sockets.get(id) as Connection | undefined);
    }
  }

  type Connection = Socket<never, Record<string, (...args: unknown[]) => void>, Record<string, never>, Data>;

  const leavePrivate = (socket: Connection) => {
    for (const room of socket.rooms) if (/^(user|shop):|^admin$/.test(room)) void socket.leave(room);
  };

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
  }

  function follow(socket: Connection, keys: unknown) {
    const wanted = watchable(keys).map(watchRoom);
    for (const room of socket.data.watching) if (!wanted.includes(room)) void socket.leave(room);
    socket.data.watching = wanted;
    void socket.join(wanted);
  }

  io.on("connection", (raw) => {
    const socket = raw as unknown as Connection;
    Object.assign(socket.data, { userId: null, until: 0, turn: 0, spent: 0, since: Date.now(), watching: [] } satisfies Data);
    socket.use((_event, next) => {
      const now = Date.now();
      if (now - socket.data.since > MESSAGE_WINDOW_MS) Object.assign(socket.data, { since: now, spent: 0 });
      if (++socket.data.spent > MAX_MESSAGES) return void socket.disconnect(true);
      next();
    });
    const listen = socket as unknown as { on: (event: string, run: (value: unknown) => void) => void };
    listen.on("auth", (token) => void identify(socket, token));
    listen.on("watch", (keys) => follow(socket, keys));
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
      if (sweep) clearInterval(sweep);
      await io.close();
    },
  };
}
