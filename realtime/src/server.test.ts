import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";

import { io, type Socket } from "socket.io-client";

import { createLiveClient } from "../../src/shared/live/client.ts";
import type { ChatNews, LiveChange } from "../../src/shared/live/protocol.ts";
import type { Places } from "./rooms.ts";
import { createLiveServer } from "./server.ts";

const SECRET = "a-secret-for-the-tests";
const ORDER = "guest-order-token-0123456789abcdefghijklmno";
const HASH = createHash("sha256").update(`order:${ORDER}`).digest("hex");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Made-up accounts: a token is "token:<id>".
const places: Record<string, Places> = { buyer: { shopId: null, admin: false }, seller: { shopId: "s1", admin: false }, boss: { shopId: null, admin: true } };
/** The chat between "buyer" and the shop "argan" (s1). */
const CHAT = "0b0e6f5e-1111-4222-8333-944445555666";
let notes: string[] = [];
let taken = 0;
let url = "";
let port = 0;
const make = (extra: object = {}) =>
  createLiveServer({
    secret: SECRET,
    origins: ["http://localhost:3000"],
    verify: async (token) => (token.startsWith("token:") ? token.slice(6) : null),
    places: async (id) => places[id] ?? { shopId: null, admin: false },
    chats: async (id, { side, keys }) =>
      keys.flatMap((key) => (side === "buyer" ? (key === "argan" ? [{ key, buyer: id, shop: "s1" }] : []) : key === CHAT && places[id]?.shopId === "s1" ? [{ key, buyer: "buyer", shop: "s1" }] : [])),
    goneAfterMs: 120,
    catalogEveryMs: 300,
    take: async () => {
      taken++;
      const all = notes;
      notes = [];
      return all;
    },
    sweepMs: 0,
    ...extra,
  });
let server = make();

const nudge = (authorization = `Bearer ${SECRET}`) => fetch(`${url}/nudge`, { method: "POST", headers: { authorization } });
const say = async (...topics: string[]) => {
  notes.push(...topics);
  assert.equal((await nudge()).status, 202);
  await wait(60);
};
const open: Socket[] = [];
async function join(auth: object, options: object = {}) {
  const socket = io(url, { transports: ["websocket"], forceNew: true, reconnection: false, auth, ...options });
  open.push(socket);
  const heard: string[] = [];
  socket.on("changed", (change: LiveChange) => heard.push([change.scope, change.what, change.id].filter(Boolean).join(" ")));
  await new Promise<void>((resolve, reject) => {
    socket.on("connect", resolve);
    socket.on("connect_error", reject);
  });
  await wait(40);
  return { socket, heard, read: () => heard.splice(0) };
}

before(async () => {
  port = await server.listen(0);
  url = `http://127.0.0.1:${port}`;
});
after(async () => {
  for (const socket of open) socket.disconnect();
  await server.close();
});

describe("the live server", () => {
  it("names a guest's order as the API does", () => {
    const api = readFileSync(new URL("../../src/lib/server/public-access.ts", import.meta.url), "utf8");
    assert.match(api, /hashOrderToken = \(token: string\) => sha256Hex\(`order:\$\{token\}`\)/);
    assert.equal(ORDER.length, 43);
  });

  it("tells each person only what is theirs", async () => {
    const [buyer, seller, boss, guest] = await Promise.all([join({ token: "token:buyer" }), join({ token: "token:seller" }), join({ token: "token:boss" }), join({})]);
    await say("user:buyer|cart", "shop:s1|orders", "admin|orders", "user:other|cart", "nonsense");
    assert.deepEqual([buyer.read(), seller.read(), boss.read(), guest.read()], [["me cart"], ["shop orders"], ["admin orders"], []]);
  });

  it("a wrong token, and asking for a private room, get nothing", async () => {
    const thief = await join({ token: "stolen", watch: ["user:buyer", "shop:s1", "admin"] });
    thief.socket.emit("watch", ["user:buyer", "shop:s1", "admin", `order:${HASH}`.slice(0, 20)]);
    await say("user:buyer|cart", "shop:s1|orders", "admin|orders", `order:${HASH}|order`);
    assert.deepEqual(thief.read(), []);
  });

  it("anyone follows a product, a shop's page, and a guest their order", async () => {
    const guest = await join({ watch: ["product:serum", `order:${ORDER}`] });
    await say("product:serum|offers", "product:cream|offers", `order:${HASH}|order`);
    assert.deepEqual(guest.read(), ["product offers serum", "order order"]);
    guest.socket.emit("watch", ["storefront:argan"]);
    await wait(40);
    await say("product:serum|offers", "storefront:argan|products");
    assert.deepEqual(guest.read(), ["storefront products argan"]);
  });

  it("every open list hears of the catalog, a burst of changes twice at most", async () => {
    const [list, page] = await Promise.all([join({ watch: ["catalog:all"] }), join({ watch: ["product:serum", "catalog:other"] })]);
    await say("catalog:all|products");
    assert.deepEqual(list.read(), ["catalog products all"]);
    for (let i = 0; i < 4; i++) await say("catalog:all|products");
    await wait(300);
    assert.deepEqual([list.read(), page.read()], [["catalog products all"], []]);
  });

  it("the same note is told once", async () => {
    const buyer = await join({ token: "token:buyer" });
    await say("user:buyer|cart", "user:buyer|cart");
    assert.deepEqual(buyer.read(), ["me cart"]);
  });

  it("signing in and out moves the connection without cutting it", async () => {
    const person = await join({});
    person.socket.emit("auth", "token:seller");
    await wait(40);
    await say("shop:s1|orders");
    assert.deepEqual(person.read(), ["shop orders"]);
    person.socket.emit("auth", "token:buyer");
    await wait(40);
    await say("shop:s1|orders", "user:seller|cart", "user:buyer|cart");
    assert.deepEqual(person.read(), ["me cart"]);
    person.socket.emit("auth", null);
    await wait(40);
    await say("user:buyer|cart");
    assert.deepEqual(person.read(), []);
  });

  it("someone taken off a shop's team stops hearing it at once", async () => {
    places.staff = { shopId: "s1", admin: false };
    const staff = await join({ token: "token:staff" });
    await say("shop:s1|orders");
    assert.deepEqual(staff.read(), ["shop orders"]);
    places.staff = { shopId: null, admin: false };
    await say("user:staff|shop");
    staff.read();
    await say("shop:s1|orders");
    assert.deepEqual(staff.read(), []);
  });

  it("only the API may nudge, and notes left without a nudge come with the next", async () => {
    const before = taken;
    assert.equal((await nudge("Bearer wrong")).status, 401);
    assert.equal((await nudge("")).status, 401);
    assert.equal((await fetch(`${url}/nudge`)).status, 405);
    assert.equal((await fetch(`${url}/health`)).status, 200);
    assert.equal(taken, before);
  });

  it("refuses a page of another website", async () => {
    await assert.rejects(join({}, { extraHeaders: { origin: "https://evil.example" } }));
    await join({}, { extraHeaders: { origin: "http://localhost:3000" } });
    await join({}, { extraHeaders: { origin: url } });
  });

  it("cuts a client that floods it", async () => {
    const noisy = await join({});
    for (let i = 0; i < 80; i++) noisy.socket.emit("watch", []);
    await wait(80);
    assert.equal(noisy.socket.connected, false);
  });

  it("a sign-in not proven again stops counting", async () => {
    const short = make({ proofLastsMs: 80 });
    const other = await short.listen(0);
    const socket = io(`http://127.0.0.1:${other}`, { transports: ["websocket"], forceNew: true, auth: { token: "token:buyer" } });
    const heard: unknown[] = [];
    socket.on("changed", (change) => heard.push(change));
    await wait(300);
    notes.push("user:buyer|cart");
    await short.collect();
    await wait(40);
    assert.deepEqual(heard, []);
    socket.disconnect();
    await short.close();
  });
});

describe("chats", () => {
  const chatting = async (token: string, view: object) => {
    const person = await join({ token });
    const news: string[] = [];
    person.socket.on("chat", (one: ChatNews) => news.push(`${one.side} ${one.key === CHAT ? "chat" : one.key} ${one.typing === undefined ? (one.online ? "online" : "away") : one.typing ? "typing" : "stopped"}`));
    person.socket.emit("chats", view);
    await wait(40);
    return { ...person, news: () => news.splice(0) };
  };
  const asBuyer = { side: "buyer", keys: ["argan"], open: "argan" };
  const asShop = { side: "shop", keys: [CHAT], open: CHAT };

  it("shows who is there, but not a quick cut", async () => {
    for (const socket of open.splice(0)) socket.disconnect();
    await wait(200);
    const buyer = await chatting("token:buyer", asBuyer);
    assert.deepEqual(buyer.news(), ["buyer argan away"]);
    const seller = await chatting("token:seller", asShop);
    assert.deepEqual([buyer.news(), seller.news()], [["buyer argan online"], ["shop chat online"]]);
    seller.socket.disconnect();
    await wait(40);
    const again = await chatting("token:seller", asShop);
    await wait(150);
    assert.deepEqual(buyer.news(), []);
    again.socket.disconnect();
    await wait(200);
    assert.deepEqual(buyer.news(), ["buyer argan away"]);
    buyer.socket.disconnect();
  });

  it("says who is typing to the other side of that chat only", async () => {
    const [buyer, seller, other, thief] = await Promise.all([chatting("token:buyer", asBuyer), chatting("token:seller", asShop), chatting("token:other", asBuyer), chatting("token:other", asShop)]);
    for (const one of [buyer, seller, other, thief]) one.news();
    buyer.socket.emit("typing", true);
    await wait(40);
    assert.deepEqual([buyer.news(), seller.news(), other.news(), thief.news()], [[], ["shop chat typing"], [], []]);
    seller.socket.emit("typing", true);
    seller.socket.emit("typing", false);
    thief.socket.emit("typing", true);
    await wait(40);
    assert.deepEqual([buyer.news(), other.news()], [["buyer argan typing", "buyer argan stopped"], []]);
    // The chat is closed: nothing more is said.
    buyer.socket.emit("chats", null);
    await wait(40);
    seller.socket.emit("typing", true);
    await wait(40);
    assert.deepEqual(buyer.news(), []);
    buyer.socket.emit("chats", { side: "buyer", keys: ["not a shop'"], open: 3 });
    for (const one of [buyer, seller, other, thief]) one.socket.disconnect();
    await wait(200);
  });

  it("the client tells what it shows as soon as it is known, and again after signing in", async () => {
    const client = createLiveClient(url);
    const news: ChatNews[] = [];
    client.listenChats((one) => one && news.push(one));
    const list = client.showChats({ side: "buyer", keys: ["argan"], open: null });
    client.start();
    await wait(100);
    const seller = await chatting("token:seller", asShop);
    assert.deepEqual(news, []);
    client.signedIn("buyer", async () => "token:buyer");
    await wait(150);
    assert.deepEqual(news.splice(0), [{ side: "buyer", key: "argan", online: true }]);
    const chat = client.showChats({ side: "buyer", keys: ["argan"], open: "argan" });
    await wait(50);
    seller.news();
    client.typing(true);
    client.typing(true);
    client.typing(false);
    await wait(50);
    assert.deepEqual(seller.news(), ["shop chat typing", "shop chat stopped"]);
    chat();
    list();
    client.stop();
    seller.socket.disconnect();
  });
});

describe("the client, app and website", () => {
  it("hears its changes, follows a sign-in, and is told to read again after a cut", async () => {
    const client = createLiveClient(url);
    const heard: (string | null)[] = [];
    client.listen((change) => heard.push(change && `${change.scope} ${change.what}`));
    const leave = client.watch(["product:serum"]);
    client.start();
    await wait(150);
    client.signedIn("buyer", async () => "token:buyer");
    await wait(100);
    await say("user:buyer|cart", "product:serum|offers");
    await wait(900);
    assert.deepEqual(heard.splice(0).sort(), ["me cart", "product offers"]);

    leave();
    await wait(120);
    await say("product:serum|offers");
    await wait(900);
    assert.deepEqual(heard.splice(0), []);

    // The server goes away and comes back at the same address.
    await server.close();
    server = make();
    await server.listen(port);
    await wait(3500);
    assert.deepEqual(heard.splice(0), [null]);
    await say("user:buyer|favorites");
    await wait(150);
    assert.deepEqual(heard.splice(0), ["me favorites"]);

    client.signedIn(null, async () => null);
    await wait(80);
    await say("user:buyer|cart");
    await wait(150);
    assert.deepEqual(heard, []);
    client.stop();
  });
});
