// Copied from src/shared/marketplace/chat.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Chat between a buyer and a shop (PLAN.md 7.12). One conversation per buyer and shop, begun by the
// buyer; the shop's whole team answers as the shop. Words, and what a sale needs: products with their
// live price, orders, true answers, photos and PDFs. Pure: shared by the app, the website
// and the API.

import type { LocalizedText } from "./localized.ts";
import type { OrderStatus } from "./order-status.ts";

export type ChatSide = "buyer" | "shop";

/** What a message is about, when it was written from a product or an order; also the product a shop shows. */
export type ChatProduct = {
  kind: "product";
  slug: string;
  name: string;
  imagePath: string | null;
  icon: string | null;
  /** What this shop asks for it now, from its cheapest size; null when it no longer sells it. */
  offer?: { price: number; compareAt: number | null; inStock: boolean } | null;
  /** It can be tried on a face. */
  simulatable?: boolean;
};
export type ChatOrder = { kind: "order"; number: string; status?: OrderStatus; total?: number };
export type ChatAbout = ChatProduct | ChatOrder;

/** Questions ready to tap: each side reads them, and their answers, in its own language. */
export const CHAT_ASKS = ["available", "deliveryTime", "returns", "whereOrder", "changeAddress"] as const;
export type ChatAsk = (typeof CHAT_ASKS)[number];

/** A true answer, from the shop's own stock, delivery and orders at that moment: never typed, never guessed. */
export type ChatAnswer =
  | { to: "available"; product: string; inStock: boolean; price: number }
  | { to: "deliveryTime"; city: LocalizedText; delivers: false }
  | { to: "deliveryTime"; city: LocalizedText; delivers: true; fee: number; freeOver: number | null; days: number | null }
  | { to: "returns"; days: number }
  | { to: "whereOrder"; number: string; status: OrderStatus };
export type ChatAnswerKey = ChatAnswer["to"];
export const isAnswerKey = (value: unknown): value is ChatAnswerKey => ["available", "deliveryTime", "returns", "whereOrder"].includes(value as string);

/** What the buyer is looking for, so the shop can suggest something. */
export type ChatWish = { concerns: string[]; /** Centimes; null for any price. */ budget: number | null };
export const MAX_WISH_CONCERNS = 3;
export const WISH_BUDGETS = [10_000, 20_000, 40_000] as const;

export type ChatContent =
  | { kind: "ask"; ask: ChatAsk }
  | { kind: "answer"; answer: ChatAnswer }
  /** The product is in `about`. `simulate`: the shop suggests to see it on one's own skin first. */
  | { kind: "product"; simulate: boolean }
  | ({ kind: "wish" } & ChatWish)
  /** Null addresses: the person who sent it closed their account. */
  | { kind: "photo"; url: string | null; full: string | null; width: number; height: number }
  | { kind: "file"; url: string | null; name: string; size: number };

export type ChatMessage = {
  id: string;
  from: ChatSide;
  /** Empty when Neem removed it, or when what it brings says it all. */
  text: string;
  at: string;
  about: ChatAbout | null;
  removed: boolean;
  content?: ChatContent | null;
};

/** `me`: I blocked them, and can undo it. `them`: they don't take my messages. */
export type ChatBlock = "me" | "them" | null;

/** The other side: `key` is the shop's slug for a buyer, the chat's id for a shop. A buyer without a name has none. */
export type ChatPerson = { key: string; name: string | null; logoPath: string | null };

export type ChatSummary = ChatPerson & { /** `brings`: what it holds besides words. */
  last: Pick<ChatMessage, "from" | "text" | "at" | "removed"> & { brings: ChatBrings | null }; unread: number; block: ChatBlock };

/** How a message that isn't only words is named in a list or a notification. */
export type ChatBrings = "product" | "order" | "simulate" | "wish" | "photo" | "file";
/** Null when its words are enough. `about`: the thing it was sent with. */
export const bringsOf = (kind: ChatSending["kind"], text: string, about: "product" | "order" | null): ChatBrings | null =>
  kind === "simulate" || kind === "wish" || kind === "photo" || kind === "file" || kind === "product" ? kind : text ? null : about;

/** How soon a shop usually answers, from its last month of chats. */
export type ReplySpeed = "minutes" | "hour" | "day";

export type ChatThread = ChatPerson & {
  /** Null before the first message. */
  id: string | null;
  verified: boolean;
  /** For a buyer: null until the shop has answered a few times. */
  replies: ReplySpeed | null;
  /** The buyer's latest orders from this shop. */
  orders: (Required<ChatOrder> & { at: string })[];
  /** For a shop: true answers to the buyer's last question, ready to send. */
  answers: ChatAnswer[];
  /** The latest ones, oldest first. */
  messages: ChatMessage[];
  /** There are older ones. */
  more: boolean;
  block: ChatBlock;
  /** The shop isn't open: nobody can write. */
  closed: boolean;
  /** When the other side last looked (ISO). */
  seenAt: string | null;
};

/** What a new message says it is about, by the names the pages know. */
export type ChatAboutRef = { product: string } | { order: string } | null;

/** What a new message brings, as it is sent: the server reads the rest itself. */
export type ChatSending =
  | { kind: "text" }
  | { kind: "ask"; ask: ChatAsk }
  | { kind: "answer"; to: ChatAnswerKey }
  | { kind: "product" | "simulate" }
  | ({ kind: "wish" } & ChatWish)
  | { kind: "photo"; fileId: string }
  | { kind: "file"; fileId: string; name: string };

const SENT_BY: Record<ChatSending["kind"], readonly ChatSide[]> = {
  text: ["buyer", "shop"],
  ask: ["buyer"],
  answer: ["shop"],
  product: ["shop"],
  simulate: ["shop"],
  wish: ["buyer"],
  photo: ["buyer", "shop"],
  file: ["buyer", "shop"],
};

const FILE_ID = /^[a-z0-9]{10,40}$/i;
/** A file's name as it shows: one line, and always a PDF's. */
export const fileName = (value: unknown) => {
  const name = (typeof value === "string" ? value : "").replace(/[\u0000-\u001f\u007f/\\\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().replace(/\.pdf$/i, "").slice(0, 80).trim();
  return `${name || "document"}.pdf`;
};

/** What a request says it brings, or null when that side can't send it. */
export function readSending(side: ChatSide, body: Record<string, unknown>, concerns: readonly string[]): ChatSending | null {
  const kind = (body.kind ?? "text") as ChatSending["kind"];
  if (!Object.hasOwn(SENT_BY, kind) || !SENT_BY[kind].includes(side)) return null;
  if (kind === "text" || kind === "product" || kind === "simulate") return { kind };
  if (kind === "ask") return CHAT_ASKS.includes(body.ask as ChatAsk) ? { kind, ask: body.ask as ChatAsk } : null;
  if (kind === "answer") return isAnswerKey(body.to) ? { kind, to: body.to } : null;
  if (kind === "wish") {
    const wanted = Array.isArray(body.concerns) ? [...new Set(body.concerns)].filter((one): one is string => concerns.includes(one as string)).slice(0, MAX_WISH_CONCERNS) : [];
    const budget: number | null = WISH_BUDGETS.find((one) => one === body.budget) ?? null;
    return wanted.length > 0 ? { kind, concerns: wanted, budget } : null;
  }
  if (typeof body.fileId !== "string" || !FILE_ID.test(body.fileId)) return null;
  return kind === "photo" ? { kind, fileId: body.fileId } : { kind, fileId: body.fileId, name: fileName(body.name) };
}

/** Biggest photo and document. */
export const MAX_CHAT_FILE = 10 * 1024 * 1024;

export const MAX_MESSAGE = 1000;
/** Messages one person can send in ten minutes, and shops a buyer can write to for the first time in a day. */
export const MAX_SENT = 30;
export const SENT_WINDOW_MINUTES = 10;
export const MAX_NEW_CHATS = 20;
/** Messages read at once. */
export const CHAT_PAGE = 40;

/** A message as it is kept: no spaces around it, no long empty gaps. Null when there is nothing to send, or too much. */
export function messageText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return text && text.length <= MAX_MESSAGE ? text : null;
}

/** A message can go without words when it brings something: a card, a file, or the product or order it is about. */
export const needsWords = (kind: ChatSending["kind"], about: ChatAboutRef) => (kind === "text" ? about === null : kind === "ask" || kind === "answer");

// Words people use when they ask, in the four languages of a Moroccan chat (French, Arabic, Darija in
// Latin letters, English). Only used to put a true answer under the shop's thumb: it still chooses.
const ASKED: [ChatAnswerKey, RegExp][] = [
  ["whereOrder", /(where|status).{0,12}order|(o[uù] (en )?est|suivi|re[cç]u).{0,16}(commande|colis)|ma commande|my order|fin (wsl|wsel|wslat)|(أين|اين|فين).{0,12}(طلب|كوموند)|طلبي|طلبيتي/iu],
  ["returns", /\breturns?\b|refund|retour|rembours|\becha?nge|إرجاع|ارجاع|استرجاع|نرجع|استبدال/iu],
  ["deliveryTime", /deliver|shipping|livr|frais de port|tawsil|tawssil|touss?il|توصيل|التوصيل|شحن|يوصل/iu],
  ["available", /available|in stock|how much|price|dispo|en stock|combien|\bprix\b|co[uû]te|ch?hal|b?ch7al|taman|thaman|kayn|kayen|متوفر|متوفّر|موجود|كاين|ثمن|الثمن|السعر|بكم|شحال|بشحال/iu],
];
/** What a message seems to ask, the most telling first. */
export const askedFor = (text: string): ChatAnswerKey[] => ASKED.filter(([, words]) => words.test(text)).map(([key]) => key);

/** A message still on its way, or one that failed. */
export type PendingMessage = ChatMessage & { state: "sending" | "failed" };
export type ShownMessage = ChatMessage & { state?: PendingMessage["state"] };

/** What a chat shows: what the server has, then what is still on its way. A message the server has isn't shown twice. */
export function shownMessages(older: readonly ChatMessage[], latest: readonly ChatMessage[], pending: readonly PendingMessage[]): ShownMessage[] {
  const known = new Map<string, ChatMessage>();
  for (const message of [...older, ...latest]) known.set(message.id, message);
  const kept = [...known.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  return [...kept, ...pending.filter((message) => !known.has(message.id))];
}

/** The last of my messages the other side has seen, if any. */
export const lastSeen = (messages: readonly ShownMessage[], me: ChatSide, seenAt: string | null) =>
  seenAt === null ? null : (messages.findLast((message) => message.from === me && !message.state && message.at <= seenAt)?.id ?? null);

/**
 * What an open chat keeps as it is read again: only the latest page comes back each time, so what was
 * already on screen stays. After a long cut there may be messages between the two: then it starts over.
 */
export function keptMessages(kept: readonly ChatMessage[], page: readonly ChatMessage[], pageHasMore: boolean): { messages: ChatMessage[]; restarted: boolean } {
  const known = new Set(kept.map((message) => message.id));
  if (kept.length > 0 && pageHasMore && !page.some((message) => known.has(message.id))) return { messages: [...page], restarted: true };
  return { messages: shownMessages(kept, page, []), restarted: false };
}

/** Messages one after the other from the same side, a few minutes apart, read as one: the time shows under the last. */
const TOGETHER_MS = 5 * 60 * 1000;
export const endsGroup = (message: ChatMessage, next: ChatMessage | undefined) =>
  !next || next.from !== message.from || Date.parse(next.at) - Date.parse(message.at) > TOGETHER_MS;

/** What the buyer last said they were looking for, until the shop answers. */
export function openWish(messages: readonly ShownMessage[]): ChatWish | null {
  const waiting = messages.slice(messages.findLastIndex((message) => message.from === "shop") + 1);
  const content = waiting.findLast((message) => message.content?.kind === "wish")?.content;
  return content?.kind === "wish" ? { concerns: content.concerns, budget: content.budget } : null;
}

export const aboutRef = (about: ChatAbout | null): ChatAboutRef => (about === null ? null : about.kind === "product" ? { product: about.slug } : { order: about.number });

/** The search that finds a shop's products for a chat: with words, for a wish, or only those to try. */
export function shopProductsSearch(shop: string, { words = "", wish = null, tryOn = false }: { words?: string; wish?: ChatWish | null; tryOn?: boolean } = {}) {
  const params = new URLSearchParams({ shop, ai: "0" });
  if (words.trim()) params.set("q", words.trim());
  wish?.concerns.forEach((concern) => params.append("concern", concern));
  if (wish?.budget) params.set("max", String(wish.budget));
  if (tryOn) params.set("sim", "1");
  return `marketplace/search?${params.toString()}`;
}

/** A search result as it goes into a chat. */
export const chatProductOf = (card: { slug: string; brand: string; name: string; imagePath: string | null; icon: string | null; price: number; compareAtPrice: number | null; simulatable: boolean }): ChatProduct => ({
  kind: "product",
  slug: card.slug,
  name: `${card.brand} ${card.name}`,
  imagePath: card.imagePath,
  icon: card.icon,
  offer: { price: card.price, compareAt: card.compareAtPrice, inStock: true },
  simulatable: card.simulatable,
});
