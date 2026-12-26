// Server-only: chats between buyers and shops (PLAN.md 7.12). A buyer finds theirs by the shop's slug,
// a shop's team by the chat's id. The shop sees the buyer's first name and an initial, never a phone
// or an email; nobody else reads a chat (an admin sees only a message someone reported).
// Few queries each: these routes run over HTTP (FEW_QUERIES in router.ts), without transactions.

import { type SQL, sql } from "drizzle-orm";

import { db } from "@/db";
import type { ChatExtra } from "@/db/schema";
import { logAdminAction } from "@/lib/server/admin";
import { fileDetails, signedFileUrl, signedImageUrl, userFolder } from "@/lib/server/imagekit";
import {
  askedFor,
  bringsOf,
  CHAT_PAGE,
  type ChatAbout,
  type ChatAboutRef,
  type ChatAnswer,
  type ChatAnswerKey,
  type ChatBlock,
  type ChatContent,
  type ChatMessage,
  type ChatSending,
  type ChatSide,
  type ChatSummary,
  type ChatThread,
  isAnswerKey,
  type LocalizedText,
  MAX_CHAT_FILE,
  MAX_NEW_CHATS,
  MAX_SENT,
  memberName,
  type OrderStatus,
  type ReplySpeed,
  RETURN_WINDOW_DAYS,
  SENT_WINDOW_MINUTES,
} from "@/shared/marketplace";

/** How many conversations a list shows, the latest first. */
const MAX_CHATS = 100;
const iso = (value: Date | string) => new Date(value).toISOString();

type PersonRow = { chat_id: string | null; slug: string; shop: string; logo_path: string | null; first_name: string | null; last_name: string | null; buyer_blocked: boolean; shop_blocked: boolean };
const person = (side: ChatSide, row: PersonRow) =>
  side === "buyer" ? { key: row.slug, name: row.shop, logoPath: row.logo_path } : { key: row.chat_id!, name: memberName(row.first_name, row.last_name), logoPath: null };
const block = (side: ChatSide, row: PersonRow): ChatBlock =>
  (side === "buyer" ? row.buyer_blocked : row.shop_blocked) ? "me" : (side === "buyer" ? row.shop_blocked : row.buyer_blocked) ? "them" : null;

const readColumn = (side: ChatSide) => (side === "buyer" ? sql`buyer_read_at` : sql`shop_read_at`);
const mine = (side: ChatSide, userId: string) => (side === "buyer" ? sql`c.user_id = ${userId}` : sql`c.shop_id = (select shop_id from shop_members where user_id = ${userId})`);

/** Conversations, the latest first, each with its last message and how many wait. */
export async function chatsOf(userId: string, side: ChatSide): Promise<ChatSummary[]> {
  const { rows } = await db.execute<PersonRow & { text: string; sent_from: ChatSide; at: string; removed: boolean; unread: number; kind: ChatSending["kind"]; about: "product" | "order" | null }>(sql`
    select c.id as chat_id, s.slug, s.name as shop, s.logo_path, u.first_name, u.last_name, c.buyer_blocked_at is not null as buyer_blocked, c.shop_blocked_at is not null as shop_blocked,
      l.text, l.kind, case when l.product_id is not null then 'product' when l.order_id is not null then 'order' end as about, l.sent_from, l.created_at as at, l.removed_at is not null as removed,
      (select count(*)::int from shop_messages m where m.chat_id = c.id and m.sent_from <> ${side} and m.created_at > coalesce(c.${readColumn(side)}, '-infinity')) as unread
    from shop_chats c join shops s on s.id = c.shop_id join users u on u.id = c.user_id
    join lateral (select text, kind, product_id, order_id, sent_from, created_at, removed_at from shop_messages m where m.chat_id = c.id order by m.created_at desc, m.id desc limit 1) l on true
    where ${mine(side, userId)}
    order by c.last_at desc limit ${MAX_CHATS}`);
  return rows.map((row) => ({
    ...person(side, row),
    last: { from: row.sent_from, text: row.removed ? "" : row.text, at: iso(row.at), removed: row.removed, brings: row.removed ? null : bringsOf(row.kind, row.text, row.about) },
    unread: row.unread,
    block: block(side, row),
  }));
}

type Place = PersonRow & { shop_id: string; user_id: string; verified: boolean; open: boolean; own: boolean; seen_at: string | null };

/** The conversation a key names, for someone who may read it. A buyer's exists before its first message (chat_id null). */
async function placeOf(userId: string, side: ChatSide, key: string): Promise<Place | null> {
  const from: SQL =
    side === "buyer"
      ? sql`shops s left join shop_chats c on c.shop_id = s.id and c.user_id = ${userId} left join users u on u.id = ${userId}
          where s.slug = ${key} and (s.status = 'approved' or c.id is not null)`
      : sql`shop_chats c join shops s on s.id = c.shop_id join shop_members me on me.shop_id = s.id and me.user_id = ${userId} join users u on u.id = c.user_id where c.id = ${key}::uuid`;
  const { rows } = await db.execute<Place>(sql`
    select c.id as chat_id, s.id as shop_id, ${side === "buyer" ? sql`${userId}::text` : sql`c.user_id`} as user_id, s.verified_at is not null as verified, s.slug, s.name as shop, s.logo_path, u.first_name, u.last_name, s.status = 'approved' as open,
      c.buyer_blocked_at is not null as buyer_blocked, c.shop_blocked_at is not null as shop_blocked, c.${readColumn(side === "buyer" ? "shop" : "buyer")} as seen_at,
      ${side === "buyer" ? sql`exists (select 1 from shop_members t where t.shop_id = s.id and t.user_id = ${userId})` : sql`false`} as own
    from ${from}`);
  return rows[0] ?? null;
}

type MessageRow = {
  id: string;
  sent_from: ChatSide;
  text: string;
  kind: ChatSending["kind"];
  extra: ChatExtra | null;
  at: string;
  removed: boolean;
  product: { slug: string; name: string; imagePath: string | null; icon: string | null; simulatable: boolean } | null;
  offer: { price: number; compareAt: number | null; inStock: boolean } | null;
  order_number: string | null;
  order_status: OrderStatus | null;
  order_total: number | null;
};

const about = (row: MessageRow): ChatAbout | null =>
  row.product ? { kind: "product", ...row.product, offer: row.offer } : row.order_number ? { kind: "order", number: row.order_number, status: row.order_status!, total: row.order_total! } : null;

function contentOf({ kind, extra }: MessageRow): ChatContent | null {
  if (kind === "ask" && extra?.ask) return { kind, ask: extra.ask };
  if (kind === "answer" && extra?.answer) return { kind, answer: extra.answer };
  if (kind === "product" || kind === "simulate") return { kind: "product", simulate: kind === "simulate" };
  if (kind === "wish" && extra?.wish) return { kind, ...extra.wish };
  const file = extra?.file ?? null;
  if (kind === "photo") return { kind, url: file && signedImageUrl(file.path, 640), full: file && signedImageUrl(file.path, 1600), width: file?.width || 1, height: file?.height || 1 };
  if (kind === "file") return { kind, url: file && signedFileUrl(file.path), name: file?.name ?? "", size: file?.size ?? 0 };
  return null;
}

/** This shop's price for a product now, from its cheapest size it still has (else its cheapest). `m` and `c` are the message and its chat. */
const OFFER = (product: SQL, shop: SQL) => sql`(
  select json_build_object('price', v.price, 'compareAt', case when v.compare_at_price > v.price then v.compare_at_price end, 'inStock', v.stock > v.reserved)
  from offers f join offer_variants_now v on v.offer_id = f.id and v.active where f.product_id = ${product} and f.shop_id = ${shop} and f.status = 'live'
  order by (v.stock > v.reserved) desc, v.price asc limit 1)`;

/** One page of a chat, oldest first: the latest messages, or those before `before`. */
async function messagesOf(chatId: string, before: string | null): Promise<{ messages: ChatMessage[]; rows: MessageRow[]; more: boolean }> {
  const { rows } = await db.execute<MessageRow>(sql`
    select m.id, m.sent_from, m.text, m.kind, m.extra, m.created_at as at, m.removed_at is not null as removed, o.number as order_number, o.status as order_status, o.total as order_total,
      case when p.id is not null then json_build_object('slug', p.slug, 'name', b.name || ' ' || p.name, 'imagePath', p.images->0->>'path', 'icon', k.icon, 'simulatable', p.simulation = 'eligible') end as product,
      case when p.id is not null then ${OFFER(sql`p.id`, sql`c.shop_id`)} end as offer
    from shop_messages m join shop_chats c on c.id = m.chat_id
    left join catalog_products p on p.id = m.product_id and p.status = 'published' left join brands b on b.id = p.brand_id left join categories k on k.id = p.category_id
    left join orders o on o.id = m.order_id
    where m.chat_id = ${chatId}::uuid ${before ? sql`and (m.created_at, m.id) < (select created_at, id from shop_messages where id = ${before}::uuid and chat_id = ${chatId}::uuid)` : sql``}
    order by m.created_at desc, m.id desc limit ${CHAT_PAGE + 1}`);
  const page = rows.slice(0, CHAT_PAGE).reverse();
  return {
    rows: page,
    messages: page.map((row) => ({
      id: row.id,
      from: row.sent_from,
      text: row.removed ? "" : row.text,
      at: iso(row.at),
      about: row.removed ? null : about(row),
      removed: row.removed,
      content: row.removed ? null : contentOf(row),
    })),
    more: rows.length > CHAT_PAGE,
  };
}

/** The buyer's latest orders from the shop: both sides have them already. */
async function ordersBetween(place: Place): Promise<ChatThread["orders"]> {
  const { rows } = await db.execute<{ number: string; status: OrderStatus; total: number; at: string }>(sql`
    select number, status, total, created_at as at from orders where user_id = ${place.user_id} and shop_id = ${place.shop_id}::uuid order by created_at desc limit 5`);
  return rows.map((row) => ({ kind: "order", number: row.number, status: row.status, total: row.total, at: iso(row.at) }));
}

/** How soon the shop's team answers, once it has often enough to say. */
async function replySpeed(shopId: string): Promise<ReplySpeed | null> {
  const { rows } = await db.execute<{ n: number; minutes: number | null }>(sql`
    with turns as (
      select m.sent_from, m.created_at, lag(m.sent_from) over w as before, lag(m.created_at) over w as asked
      from shop_messages m join shop_chats c on c.id = m.chat_id where c.shop_id = ${shopId}::uuid and m.created_at > now() - interval '30 days'
      window w as (partition by m.chat_id order by m.created_at, m.id)
    ) select count(*)::int as n, percentile_cont(0.5) within group (order by extract(epoch from created_at - asked) / 60)::float as minutes from turns where sent_from = 'shop' and before = 'buyer'`);
  const { n, minutes } = rows[0]!;
  if (n < 5 || minutes === null || minutes > 24 * 60) return null;
  return minutes <= 10 ? "minutes" : minutes <= 60 ? "hour" : "day";
}

type Facts = { product: string | null; order: string | null; city: string | null };

/** The true answer to a question, from what the shop has now; null when there is none to give. */
async function answerTo(place: Place, to: ChatAnswerKey, facts: Facts): Promise<ChatAnswer | null> {
  if (to === "returns") return { to, days: RETURN_WINDOW_DAYS };
  if (to === "available") {
    if (!facts.product) return null;
    const { rows } = await db.execute<{ name: string; offer: { price: number; inStock: boolean } | null }>(sql`
      select b.name || ' ' || p.name as name, ${OFFER(sql`p.id`, sql`${place.shop_id}::uuid`)} as offer from catalog_products p join brands b on b.id = p.brand_id where p.slug = ${facts.product}`);
    const found = rows[0];
    return found?.offer ? { to, product: found.name, inStock: found.offer.inStock, price: found.offer.price } : null;
  }
  if (to === "whereOrder") {
    const { rows } = await db.execute<{ number: string; status: OrderStatus }>(sql`
      select number, status from orders where user_id = ${place.user_id} and shop_id = ${place.shop_id}::uuid order by number = ${facts.order} desc nulls last, status in ('placed', 'confirmed', 'shipped') desc, created_at desc limit 1`);
    return rows[0] ? { to, number: rows[0].number, status: rows[0].status } : null;
  }
  const { rows } = await db.execute<{ names: LocalizedText; fee: number | null; free_over: number | null; eta_days: number | null }>(sql`
    select ci.names, z.fee, z.free_over, z.eta_days from cities ci left join shop_delivery_zones z on z.city_id = ci.id and z.shop_id = ${place.shop_id}::uuid
    where ci.id = coalesce(${facts.city}::text, (select city_id from orders where user_id = ${place.user_id} and shop_id = ${place.shop_id}::uuid order by created_at desc limit 1))`);
  const zone = rows[0];
  if (!zone) return null;
  return zone.fee === null ? { to, city: zone.names, delivers: false } : { to, city: zone.names, delivers: true, fee: zone.fee, freeOver: zone.fee > 0 ? zone.free_over : null, days: zone.eta_days };
}

/** What the chat is about at its end: the last product, order and city that came up. */
function factsOf(rows: readonly MessageRow[]): Facts {
  return {
    product: rows.findLast((row) => row.product && !row.removed)?.product?.slug ?? null,
    order: rows.findLast((row) => row.order_number)?.order_number ?? null,
    city: rows.findLast((row) => row.extra?.city)?.extra?.city ?? null,
  };
}

/** For a shop: true answers to what the buyer asked since its last word. */
async function answersFor(place: Place, rows: readonly MessageRow[]): Promise<ChatAnswer[]> {
  const waiting = rows.slice(rows.findLastIndex((row) => row.sent_from === "shop") + 1).filter((row) => !row.removed);
  const asked = [...new Set(waiting.flatMap((row) => (row.extra?.ask ? (isAnswerKey(row.extra.ask) ? [row.extra.ask] : []) : askedFor(row.text))))].slice(-3);
  if (asked.length === 0) return [];
  const facts = factsOf(rows);
  return (await Promise.all(asked.map((to) => answerTo(place, to, facts)))).filter((answer) => answer !== null);
}

export async function chatOf(userId: string, side: ChatSide, key: string, before: string | null): Promise<ChatThread | null> {
  const place = await placeOf(userId, side, key);
  if (!place || place.own) return null;
  const page = place.chat_id ? await messagesOf(place.chat_id, before) : { messages: [], rows: [], more: false };
  const [orders, replies, answers] = before ? [[], null, []] : await Promise.all([ordersBetween(place), side === "buyer" ? replySpeed(place.shop_id) : null, side === "shop" ? answersFor(place, page.rows) : []]);
  return {
    ...person(side, place),
    id: place.chat_id,
    verified: side === "buyer" && place.verified,
    messages: page.messages,
    more: page.more,
    orders,
    replies,
    answers,
    block: block(side, place),
    closed: !place.open,
    seenAt: place.seen_at && iso(place.seen_at),
  };
}

export type SendResult = { status: "sent"; chatId: string } | { status: "not_found" | "own_shop" | "closed" | "blocked" | "too_many" | "invalid_message" | "not_sold" };

/** The photo or the PDF just uploaded, checked to be the sender's own; null when it isn't one we take. */
async function uploadedFile(userId: string, sending: Extract<ChatSending, { fileId: string }>): Promise<NonNullable<ChatExtra["file"]> | null> {
  const file = await fileDetails(sending.fileId);
  if (!file || !file.path.startsWith(`${userFolder(userId)}/chats/`) || file.size > MAX_CHAT_FILE) return null;
  if (sending.kind === "photo") return file.fileType === "image" && file.width && file.height ? { path: file.path, name: "", size: file.size, width: file.width, height: file.height } : null;
  return file.path.toLowerCase().endsWith(".pdf") && file.fileType !== "image" ? { path: file.path, name: sending.name, size: file.size, width: 0, height: 0 } : null;
}

export type NewMessage = { id: string; text: string; about: ChatAboutRef; sending: ChatSending; city: string | null };

/** Adds a message; the same one again changes nothing. The sender has read what came before it. */
export async function sendMessage(userId: string, side: ChatSide, key: string, message: NewMessage): Promise<SendResult> {
  const place = await placeOf(userId, side, key);
  if (!place) return { status: "not_found" };
  if (place.own) return { status: "own_shop" };
  if (!place.open) return { status: "closed" };
  if (block(side, place)) return { status: "blocked" };
  let chatId = place.chat_id;
  if (!chatId) {
    const { rows } = await db.execute<{ id: string }>(sql`
      with made as (
        insert into shop_chats (shop_id, user_id) select ${place.shop_id}::uuid, ${userId}
        where (select count(*) from shop_chats where user_id = ${userId} and created_at > now() - interval '1 day') < ${MAX_NEW_CHATS}
        on conflict do nothing returning id
      ) select id from made union all select id from shop_chats where user_id = ${userId} and shop_id = ${place.shop_id}::uuid limit 1`);
    if (!rows[0]) return { status: "too_many" };
    chatId = rows[0].id;
  }
  const { about: ref, sending } = message;
  const extra: ChatExtra = side === "buyer" && message.city ? { city: message.city } : {};
  if (sending.kind === "ask") extra.ask = sending.ask;
  if (sending.kind === "wish") extra.wish = { concerns: sending.concerns, budget: sending.budget };
  if (sending.kind === "photo" || sending.kind === "file") {
    extra.file = await uploadedFile(userId, sending);
    if (!extra.file) return { status: "invalid_message" };
  }
  if (sending.kind === "answer") {
    // The facts are read here, at the moment they are given.
    const answer = await answerTo(place, sending.to, factsOf((await messagesOf(chatId, null)).rows));
    if (!answer) return { status: "invalid_message" };
    extra.answer = answer;
  }
  if (sending.kind === "product" || sending.kind === "simulate") {
    // A shop shows what it sells, and suggests to try only what can be.
    if (!ref || !("product" in ref)) return { status: "invalid_message" };
    const { rows: sold } = await db.execute(sql`
      select 1 from offers f join catalog_products p on p.id = f.product_id where f.shop_id = ${place.shop_id}::uuid and p.slug = ${ref.product} and f.status = 'live' and p.status = 'published' ${sending.kind === "simulate" ? sql`and p.simulation = 'eligible'` : sql``}`);
    if (sold.length === 0) return { status: "not_sold" };
  }
  // What it is about has to be real: a product of the catalog, an order between these two.
  const productId = ref && "product" in ref ? sql`(select id from catalog_products where slug = ${ref.product} and status = 'published')` : sql`null::uuid`;
  const orderId = ref && "order" in ref ? sql`(select o.id from orders o join shop_chats c on c.shop_id = o.shop_id and c.user_id = o.user_id where o.number = ${ref.order} and c.id = ${chatId}::uuid)` : sql`null::uuid`;
  const { rows } = await db.execute<{ added: boolean }>(sql`
    with added as (
      insert into shop_messages (id, chat_id, sent_from, sender_id, text, kind, extra, product_id, order_id)
      select ${message.id}::uuid, ${chatId}::uuid, ${side}, ${userId}, ${message.text}, ${sending.kind}, ${Object.keys(extra).length > 0 ? JSON.stringify(extra) : null}::jsonb, ${productId}, ${orderId}
      where (select count(*) from shop_messages where sender_id = ${userId} and created_at > now() - make_interval(mins => ${SENT_WINDOW_MINUTES})) < ${MAX_SENT}
      on conflict (id) do nothing returning created_at
    ), moved as (
      update shop_chats set last_at = added.created_at, ${readColumn(side)} = added.created_at from added where id = ${chatId}::uuid returning 1
    )
    select exists (select 1 from added) or exists (select 1 from shop_messages where id = ${message.id}::uuid and chat_id = ${chatId}::uuid and sender_id = ${userId}) as added`);
  return rows[0]?.added ? { status: "sent", chatId } : { status: "too_many" };
}

/** Everything so far is read, and its notice in the inbox with it (the whole team's, for a shop). False when there is no such chat. */
export async function readChat(userId: string, side: ChatSide, key: string): Promise<boolean> {
  const place = await placeOf(userId, side, key);
  if (!place?.chat_id) return false;
  const readers = side === "buyer" ? sql`user_id = ${userId}` : sql`user_id in (select user_id from shop_members where shop_id = ${place.shop_id}::uuid)`;
  await Promise.all([
    // Only when something waits: reading again tells no screen anything new.
    db.execute(sql`
      update shop_chats c set ${readColumn(side)} = now() where id = ${place.chat_id}::uuid
        and exists (select 1 from shop_messages m where m.chat_id = c.id and m.sent_from <> ${side} and m.created_at > coalesce(c.${readColumn(side)}, '-infinity'))`),
    db.execute(sql`update notifications set read_at = now() where ${readers} and key = ${chatNoticeKey(side, place.chat_id)} and read_at is null`),
  ]);
  return true;
}

/** Stops the other side from writing, or lets it again. */
export async function blockChat(userId: string, side: ChatSide, key: string, on: boolean): Promise<boolean> {
  const place = await placeOf(userId, side, key);
  if (!place?.chat_id) return false;
  const column = side === "buyer" ? sql`buyer_blocked_at` : sql`shop_blocked_at`;
  await db.execute(sql`update shop_chats set ${column} = ${on ? sql`coalesce(${column}, now())` : sql`null`} where id = ${place.chat_id}::uuid`);
  return true;
}

/** An admin takes a reported message down: both sides see that it was removed. */
export async function removeMessage(adminId: string, id: string, reason: string): Promise<{ status: "done" | "not_found" }> {
  const { rows } = await db.execute<{ fresh: boolean }>(sql`
    with before as (select id, removed_at from shop_messages where id = ${id}::uuid)
    update shop_messages m set removed_at = coalesce(m.removed_at, now()) from before where m.id = before.id returning before.removed_at is null as fresh`);
  if (!rows[0]) return { status: "not_found" };
  if (rows[0].fresh) await logAdminAction(adminId, "message.remove", { type: "message", id }, { reason });
  return { status: "done" };
}

/** One notice per chat in the inbox: a new message brings it back to the top. */
export const chatNoticeKey = (side: ChatSide, chatId: string) => `chat:${side}:${chatId}`;
