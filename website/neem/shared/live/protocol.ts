// Copied from src/shared/live/protocol.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// The live system's words (PLAN.md 7.10), shared by the live server, the app and the website. A
// message only says what changed; screens then read it from the API, which checks who may see it.
//
// The database writes topics, "<room>|<what>" (drizzle/0038_live_events.sql):
//   user:<id>|cart, shop:<id>|orders, admin|shops, order:<hash>|order   told to those it belongs to
//   product:<slug>|offers, storefront:<slug>|shop                      told to whoever watches the page
//   catalog:all|products                                               what buyers can find changed: told to every open list

export type LiveScope = "me" | "shop" | "admin" | "order" | "product" | "storefront" | "catalog";
/** `id`: the page's slug, for a product or a shop's public page. */
export type LiveChange = { scope: LiveScope; what: string; id: string | null };

/** What anyone may follow: a product's or a shop's public page, the catalog as a whole, and a guest's order by its private token. */
export type WatchKind = "product" | "storefront" | "catalog" | "order";
export type WatchKey = `${WatchKind}:${string}`;

/** A product came, left, was approved or is back in stock: Home and every list of products follow it. */
export const CATALOG: WatchKey = "catalog:all";

/** One page follows a handful; a long cart or a list of guest orders, some more. */
export const MAX_WATCHED = 120;
/** A signed-in connection proves itself again at least this often, or it becomes a guest's. */
export const RENEW_EVERY_MS = 10 * 60_000;
export const PROOF_LASTS_MS = 15 * 60_000;

const KINDS: Record<string, LiveScope> = { user: "me", shop: "shop", order: "order", product: "product", storefront: "storefront", catalog: "catalog" };

/** A topic as the database wrote it: the room it is told to, and the message. Null when it makes no sense. */
export function readTopic(topic: string): { room: string; change: LiveChange } | null {
  const bar = topic.lastIndexOf("|");
  if (bar <= 0 || bar === topic.length - 1) return null;
  const [room, what] = [topic.slice(0, bar), topic.slice(bar + 1)];
  if (room === "admin") return { room, change: { scope: "admin", what, id: null } };
  const colon = room.indexOf(":");
  const scope = colon > 0 && colon < room.length - 1 ? KINDS[room.slice(0, colon)] : undefined;
  if (!scope) return null;
  const isPublic = scope === "product" || scope === "storefront" || scope === "catalog";
  return { room, change: { scope, what, id: isPublic ? room.slice(colon + 1) : null } };
}

const WATCHABLE = /^(product|storefront):[a-z0-9][a-z0-9-]{0,119}$|^catalog:all$|^order:[A-Za-z0-9_-]{43}$/;

/** The keys a client may follow, of those it sent. */
export const watchable = (keys: unknown): WatchKey[] =>
  Array.isArray(keys) ? [...new Set(keys.filter((key): key is WatchKey => typeof key === "string" && WATCHABLE.test(key)))].slice(0, MAX_WATCHED) : [];

// ─── Chats (PLAN.md 7.12): who is there, and who is typing ──────────────────────────────────────
// Told straight from one side to the other: nothing of it is kept.

export type ChatSideName = "buyer" | "shop";
/** What a client shows: the chats of a list, and the one that is open. `keys` as in the API: the shop's slug for a buyer, the chat's id for a shop. */
export type ChatView = { side: ChatSideName; keys: string[]; open: string | null };
/** Told about a chat: the other side has Neem open, or is writing. */
export type ChatNews = { side: ChatSideName; key: string; online?: boolean; typing?: boolean };

export const MAX_CHATS_WATCHED = 30;
/** Typing is told again at most this often, and is over when nothing came for a while. */
export const TYPING_EVERY_MS = 2500;
export const TYPING_LASTS_MS = 5000;

const CHAT_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SHOP_SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** The view a client sent, or null. */
export function readChatView(value: unknown): ChatView | null {
  const view = value as Partial<ChatView> | null;
  if (!view || (view.side !== "buyer" && view.side !== "shop") || !Array.isArray(view.keys)) return null;
  const shape = view.side === "buyer" ? SHOP_SLUG : CHAT_ID;
  const valid = (key: unknown): key is string => typeof key === "string" && shape.test(key);
  const open = valid(view.open) ? view.open : null;
  const keys = [...new Set([...(open ? [open] : []), ...view.keys.filter(valid)])].slice(0, MAX_CHATS_WATCHED);
  return keys.length > 0 ? { side: view.side, keys, open } : null;
}
