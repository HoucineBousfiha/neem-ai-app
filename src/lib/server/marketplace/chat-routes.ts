// Server-only: the chat routes, the same for a buyer (by the shop's slug) and a shop's team (by the
// chat's id). See marketplace/chats.ts.

import { isUuid } from "@/lib/routine-schedule";
import { PROFILE_CONCERNS } from "@/lib/skin-concerns";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { cityOf } from "@/lib/server/marketplace/catalog";
import { announceMessage } from "@/lib/server/marketplace/chat-notify";
import { blockChat, chatOf, chatsOf, readChat, sendMessage } from "@/lib/server/marketplace/chats";
import { type ChatAboutRef, type ChatSide, type ChatSummary, type ChatThread, messageText, needsWords, readSending } from "@/shared/marketplace";

export type ChatsResponse = { chats: ChatSummary[] };
export type ChatResponse = ChatThread;

const STATUS = { not_found: 404, own_shop: 403, closed: 403, blocked: 403, too_many: 429, invalid_message: 400, not_sold: 409 } as const;

function aboutOf(body: Record<string, unknown>): ChatAboutRef {
  if (typeof body.product === "string") return { product: body.product };
  return typeof body.order === "string" ? { order: body.order } : null;
}

/** The two routes of one side: its list, and one chat. */
export function chatRoutes(side: ChatSide) {
  const keyOf = (params: Record<string, string>) => {
    const key = (side === "buyer" ? params.shop : params.id) ?? "";
    return side === "shop" && !isUuid(key) ? null : key || null;
  };

  /** Conversations, the latest first. */
  async function list(request: Request) {
    const userId = await authenticate(request);
    if (!userId) return unauthorized();
    return Response.json({ chats: await chatsOf(userId, side) } satisfies ChatsResponse, { headers: noStore });
  }

  /** The chat's latest messages, or with `?before=<message id>` older ones. A buyer's is empty before the first message. */
  async function read(request: Request, params: Record<string, string>) {
    const userId = await authenticate(request);
    if (!userId) return unauthorized();
    const key = keyOf(params);
    const before = new URL(request.url).searchParams.get("before");
    const chat = key && (!before || isUuid(before)) ? await chatOf(userId, side, key, before) : null;
    return chat ? Response.json(chat satisfies ChatResponse, { headers: noStore }) : error("not_found", 404);
  }

  /**
   * Sends `{ id, text, product?, order?, city?, kind?, … }`: words, or a question tapped (`ask`), a true
   * answer (`to`), a product or an invitation to try it, a wish (`concerns`, `budget`), a photo or a PDF
   * (`fileId`, `name`). `id` is the sender's own, so a retry sends nothing twice.
   */
  async function send(request: Request, params: Record<string, string>) {
    const userId = await authenticate(request);
    if (!userId) return unauthorized();
    const key = keyOf(params);
    const body = await jsonBody(request);
    const sending = body && readSending(side, body, PROFILE_CONCERNS);
    const text = messageText(body?.text) ?? (sending && !needsWords(sending.kind, aboutOf(body)) && !body?.text ? "" : null);
    const id = typeof body?.id === "string" ? body.id.toLowerCase() : "";
    if (!key) return error("not_found", 404);
    if (!body || !sending || text === null || !isUuid(id)) return error("invalid_message", 400);
    const result = await sendMessage(userId, side, key, { id, text, about: aboutOf(body), sending, city: cityOf(body.city) });
    if (result.status !== "sent") return error(result.status, STATUS[result.status]);
    await announceMessage(id);
    return Response.json({ ok: true }, { status: 201 });
  }

  /** `{ read: true }`: everything so far is read. `{ blocked: true | false }`: whether the other side may write. */
  async function change(request: Request, params: Record<string, string>) {
    const userId = await authenticate(request);
    if (!userId) return unauthorized();
    const key = keyOf(params);
    const body = await jsonBody(request);
    if (typeof body?.blocked !== "boolean" && body?.read !== true) return error("invalid_change", 400);
    const done = key && (typeof body.blocked === "boolean" ? await blockChat(userId, side, key, body.blocked) : await readChat(userId, side, key));
    return done ? Response.json({ ok: true }) : error("not_found", 404);
  }

  return { list, read, send, change };
}
