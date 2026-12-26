// Server-only: tells the other side about a message nobody has read yet: a notice in the inbox (one
// per chat) and a push. Asked for after each message; Inngest waits a moment first, so someone
// looking at the chat isn't told, and a burst of messages is one push.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { inngest, messageSent } from "@/inngest/client";
import { chatMessage } from "@/lib/server/chat-message";
import { bringsOf, type ChatSending, type ChatSide, memberName } from "@/shared/marketplace";

import { chatNoticeKey } from "./chats";
import { pushTo } from "./order-notifications";

/** The message is already saved: a failure here is logged and never fails the request. */
export async function announceMessage(id: string) {
  try {
    await inngest.send(messageSent.create({ id }, { id: `chat-message-${id}` }));
  } catch (err) {
    console.error("Chat message event failed:", err instanceof Error ? err.message : err);
  }
}

export async function notifyMessage(id: string) {
  const { rows } = await db.execute<{ chat_id: string; shop_id: string; user_id: string; slug: string; shop: string; sent_from: ChatSide; text: string; kind: ChatSending["kind"]; about: "product" | "order" | null; first_name: string | null; last_name: string | null }>(sql`
    select c.id as chat_id, c.shop_id, c.user_id, s.slug, s.name as shop, m.sent_from, m.text, m.kind, case when m.product_id is not null then 'product' when m.order_id is not null then 'order' end as about, u.first_name, u.last_name
    from shop_messages m join shop_chats c on c.id = m.chat_id join shops s on s.id = c.shop_id join users u on u.id = c.user_id
    where m.id = ${id}::uuid and m.removed_at is null
      and m.created_at > coalesce(case m.sent_from when 'buyer' then c.shop_read_at else c.buyer_read_at end, '-infinity')
      -- The last one of a burst speaks for all.
      and not exists (select 1 from shop_messages n where n.chat_id = c.id and n.sent_from = m.sent_from and n.created_at > m.created_at)`);
  const found = rows[0];
  if (!found) return { people: 0, sent: 0 };
  const side: ChatSide = found.sent_from === "buyer" ? "shop" : "buyer";
  const chat = side === "buyer" ? found.slug : found.chat_id;
  const name = side === "buyer" ? found.shop : memberName(found.first_name, found.last_name);
  const people =
    side === "buyer" ? [found.user_id] : (await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${found.shop_id}::uuid`)).rows.map((row) => row.user_id);
  const data = JSON.stringify({ kind: "chat", side, chat, name });
  for (const userId of people)
    await db.execute(sql`
      insert into notifications (user_id, key, data) values (${userId}, ${chatNoticeKey(side, found.chat_id)}, ${data}::jsonb)
      on conflict (user_id, key) do update set data = excluded.data, read_at = null, created_at = now()`);
  const sent = await pushTo(people.map((userId) => ({ userId, message: (device) => chatMessage(device, { side, chat, name, text: found.text, brings: bringsOf(found.kind, found.text, found.about) }) })));
  return { people: people.length, sent };
}
