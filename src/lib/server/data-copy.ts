// Server-only: "Request a copy of my data" (PLAN.md section 6). The person gets a private link by
// email; its page on the website asks for the data and the photos' addresses here and makes one ZIP
// in the browser. Nothing is prepared or stored on our side: a request on EAS Hosting has too little
// time to pack photos, and a second copy of someone's data would be one more thing to protect.
//
// Every table with a `user_id` is either read below or named in data-copy.test.ts with the reason
// it isn't: a new one fails that test until someone decides.

import { and, eq, gt, lt, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { dataCopies, users } from "@/db/schema";
import { dataCopyEmail } from "@/lib/server/data-copy-email";
import { signedOriginalUrl, userFolder } from "@/lib/server/imagekit";
import { hashDataCopyToken, newOrderToken } from "@/lib/server/public-access";
import { sendEmail } from "@/lib/server/resend";
import type { Locale } from "@/lib/server/simulation-prompts";
import { website } from "@/lib/server/website";

/** How long the link works. */
export const DATA_COPY_DAYS = 3;
/** Links one account can ask for in 24 hours. */
const DAILY_LINKS = 3;

/** The key goes after "#": browsers never send that part to the website, so it isn't in any log. */
export const dataCopyLink = (origin: string, locale: Locale, token: string) => `${origin}${locale === "en" ? "" : `/${locale}`}/my-data#${token}`;

export type DataCopyRequestResult = "sent" | "no_email" | "too_many";

/** Emails a new link; the ones before it stop working. */
export async function requestDataCopy(userId: string, locale: Locale): Promise<DataCopyRequestResult> {
  const [user] = await db.select({ email: users.email, firstName: users.firstName }).from(users).where(eq(users.id, userId));
  if (!user?.email) return "no_email";
  const token = newOrderToken();
  const tokenHash = await hashDataCopyToken(token);
  // Counted and added in one statement, so taps at the same moment can't pass the limit by much.
  const { rows } = await db.execute<{ id: string }>(sql`
    insert into data_copies (user_id, token_hash, locale, expires_at)
    select ${userId}, ${tokenHash}, ${locale}, now() + make_interval(days => ${DATA_COPY_DAYS})
    where (select count(*) from data_copies where user_id = ${userId} and created_at > now() - interval '24 hours') < ${DAILY_LINKS}
    returning id`);
  if (!rows[0]) return "too_many";
  const { id } = rows[0];
  try {
    await sendEmail({ to: user.email, ...dataCopyEmail({ language: locale, firstName: user.firstName, url: dataCopyLink(website(), locale, token), days: DATA_COPY_DAYS }), tags: { category: "data_copy" } }, `data-copy:${id}`);
  } catch (err) {
    // Never sent: it doesn't count, and an earlier link keeps working.
    await db.delete(dataCopies).where(eq(dataCopies.id, id));
    throw err;
  }
  await db.update(dataCopies).set({ expiresAt: sql`now()` }).where(and(eq(dataCopies.userId, userId), ne(dataCopies.id, id), gt(dataCopies.expiresAt, sql`now()`)));
  return "sent";
}

/** Links past their time (kept a day longer for the daily limit); swept nightly. */
export async function sweepDataCopies() {
  const swept = await db.delete(dataCopies).where(and(lt(dataCopies.expiresAt, sql`now()`), lt(dataCopies.createdAt, sql`now() - interval '1 day'`))).returning({ id: dataCopies.id });
  return swept.length;
}

/** `data` is JSON text, made by the database: a request has too little time to build it here. */
export type DataCopy = { data: string; images: { file: string; url: string }[] };

/** What the link opens to; null when it doesn't exist or its time is over. */
export async function openDataCopy(token: string): Promise<DataCopy | null> {
  const [copy] = await db
    .select({ userId: dataCopies.userId })
    .from(dataCopies)
    .where(and(eq(dataCopies.tokenHash, await hashDataCopyToken(token)), gt(dataCopies.expiresAt, sql`now()`)));
  if (!copy) return null;
  return readDataCopy(copy.userId);
}

/** Rows as a JSON list, [] when there are none. */
const list = (query: ReturnType<typeof sql>) => sql`(select coalesce(json_agg(row_to_json(r)), '[]'::json) from (${query}) r)`;

/**
 * Everything kept about the person, in plain names. Left out on purpose: internal model settings and
 * checks, push tokens, and other people's data (a shop's buyers, its team).
 */
export async function readDataCopy(userId: string): Promise<DataCopy | null> {
  const mine = `${userFolder(userId)}/%`;
  const id = sql`${userId}`;
  const [{ rows }, images] = await Promise.all([
    db.execute<{ data: string }>(sql`
      select json_build_object(
        'exportedAt', now(),
        'account', (select row_to_json(r) from (
          select u.id, u.email, u.first_name as "firstName", u.last_name as "lastName", u.image_url as "photo", u.locale as "language",
            f.slug as "faceModel", u.city_id as "city", u.shown_cities as "otherCitiesShown", u.free_credits as "freeCredits", u.disclaimer_accepted_at as "disclaimerAcceptedAt", u.created_at as "createdAt",
            (select claimed_at from free_credit_claims where user_id = u.id limit 1) as "freeSimulationGivenAt"
          from users u left join face_models f on f.id = u.face_model_id where u.id = ${id}) r),
        'neemPlus', ${list(sql`select is_pro as "active", product_id as "plan", period, expires_at as "expiresAt", store, updated_at as "updatedAt" from entitlements where user_id = ${id}`)},
        'skinProfiles', ${list(sql`select id, raw_description as "description", selected_concerns as "chosenConcerns", concerns, locale as "language", confirmed_at as "confirmedAt", created_at as "createdAt" from skin_profiles where user_id = ${id} order by created_at`)},
        'personalizedFaces', ${list(sql`select concerns, status, case when image_path is not null then 'photos/face-' || id || '.jpg' end as "photo", created_at as "createdAt" from personalized_faces where user_id = ${id} order by created_at`)},
        'productScans', ${list(sql`select id, extraction as "reading", relevance, case when front_image_path like ${mine} then 'photos/scan-' || id || '.jpg' end as "photo",
            case when label_image_path like ${mine} then 'photos/scan-' || id || '-label.jpg' end as "labelPhoto", created_at as "createdAt" from product_scans where user_id = ${id} order by created_at`)},
        'productReports', ${list(sql`select issue, note, status, created_at as "createdAt" from product_scan_reports where user_id = ${id} order by created_at`)},
        'reports', ${list(sql`select kind as "about", seen->>'title' as "name", issue, note, status, created_at as "createdAt" from content_reports where user_id = ${id} order by created_at`)},
        'simulations', ${list(sql`select s.id, s.status, s.product_snapshot as "product", s.relevance, s.summaries, s.locale as "language", s.saved_at as "savedAt", s.completed_at as "completedAt", s.created_at as "createdAt",
            s.skin_profile_id as "skinProfile", case when s.day_zero_image_path like ${mine} then 'photos/simulation-' || s.id || '-day-0.jpg' end as "day0Photo",
            (select coalesce(json_agg(json_build_object('day', sf.day, 'status', sf.status, 'photo', case when sf.image_path is not null then 'photos/simulation-' || s.id || '-day-' || sf.day || '.jpg' end) order by sf.day), '[]'::json) from simulation_frames sf where sf.simulation_id = s.id) as "days"
          from simulations s where s.user_id = ${id} order by s.created_at`)},
        'routines', ${list(sql`select id, product_brand as "brand", product_name as "product", product_category as "category", morning, evening, frequency, weekdays, usage_plan as "usage", morning_reminder_minutes as "morningReminderMinutes",
            evening_reminder_minutes as "eveningReminderMinutes", status, starts_on as "startsOn", paused_on as "pausedOn", created_at as "createdAt" from routines where user_id = ${id} order by created_at`)},
        'routineCheckIns', ${list(sql`select routine_id as "routine", date, slot as "time", completed_at as "doneAt" from routine_completions where user_id = ${id} order by date, slot`)},
        'askNeem', ${list(sql`select c.title, c.saved_at as "savedAt", c.created_at as "createdAt",
            (select coalesce(json_agg(json_build_object('from', case m.role when 'user' then 'you' else 'neem' end, 'text', m.content, 'at', m.created_at) order by m.created_at), '[]'::json) from assistant_messages m where m.conversation_id = c.id and m.user_id = ${id}) as "messages",
            (select coalesce(json_agg(json_build_object('offer', a.kind, 'status', a.status, 'at', a.created_at) order by a.created_at), '[]'::json) from assistant_actions a where a.conversation_id = c.id and a.user_id = ${id}) as "offers"
          from assistant_conversations c where c.user_id = ${id} order by c.created_at`)}
      )::text as data`),
    db.execute<{ file: string; path: string }>(sql`
      select 'photos/face-' || id || '.jpg' as file, image_path as path from personalized_faces where user_id = ${id} and image_path like ${mine}
      union all select 'photos/scan-' || id || '.jpg', front_image_path from product_scans where user_id = ${id} and front_image_path like ${mine}
      union all select 'photos/scan-' || id || '-label.jpg', label_image_path from product_scans where user_id = ${id} and label_image_path like ${mine}
      union all select 'photos/simulation-' || id || '-day-0.jpg', day_zero_image_path from simulations where user_id = ${id} and day_zero_image_path like ${mine}
      union all select 'photos/simulation-' || s.id || '-day-' || f.day || '.jpg', f.image_path from simulation_frames f join simulations s on s.id = f.simulation_id where s.user_id = ${id} and f.image_path is not null
      union all select 'photos/return-' || r.id || '-' || p.n || '.jpg', p.path from return_requests r join orders o on o.id = r.order_id cross join lateral jsonb_array_elements_text(r.photos) with ordinality as p(path, n) where o.user_id = ${id}
      union all select 'photos/message-' || m.id || '.jpg', m.extra->'file'->>'path' from shop_messages m join shop_chats c on c.id = m.chat_id where c.user_id = ${id} and m.sent_from = 'buyer' and m.kind = 'photo' and m.extra->'file'->>'path' is not null`),
  ]);
  // The shopping half is its own query: one statement may hold only so many values.
  const shopping = await db.execute<{ data: string }>(sql`
    select json_build_object(
      'orders', ${list(sql`select o.number, o.status, s.name as "shop", o.contact_name as "name", o.phone, ci.names->>'en' as "city", o.address, c.note, o.subtotal / 100.0 as "productsMad", o.delivery_fee / 100.0 as "deliveryMad", o.total / 100.0 as "totalMad",
          o.cancel_reason as "cancelReason", o.created_at as "placedAt", o.delivered_at as "deliveredAt",
          (select coalesce(json_agg(json_build_object('brand', i.snapshot->>'brand', 'product', i.snapshot->>'name', 'size', i.snapshot->>'variant', 'priceMad', i.unit_price / 100.0, 'quantity', i.quantity)), '[]'::json) from order_items i where i.order_id = o.id) as "items",
          (select coalesce(json_agg(json_build_object('status', e.status, 'at', e.created_at) order by e.created_at), '[]'::json) from order_events e where e.order_id = o.id) as "history",
          (select coalesce(json_agg(json_build_object('status', r.status, 'reason', r.reason, 'details', r.details, 'shopAnswer', r.shop_note, 'at', r.created_at,
            'photos', (select coalesce(json_agg('photos/return-' || r.id || '-' || p.n || '.jpg'), '[]'::json) from jsonb_array_elements_text(r.photos) with ordinality as p(path, n)))), '[]'::json) from return_requests r where r.order_id = o.id) as "returns"
        from orders o join checkouts c on c.id = o.checkout_id join shops s on s.id = o.shop_id join cities ci on ci.id = o.city_id where o.user_id = ${id} order by o.created_at`)},
      'cart', ${list(sql`select p.name as "product", v.label as "size", ca.quantity, ca.created_at as "addedAt" from cart_items ca join offer_variants ov on ov.id = ca.offer_variant_id join product_variants v on v.id = ov.variant_id join catalog_products p on p.id = v.product_id where ca.user_id = ${id}`)},
      'reviews', ${list(sql`select p.name as "product", s.name as "shop", r.product_rating as "productRating", r.shop_rating as "shopRating", r.text, r.status, r.created_at as "createdAt" from reviews r join catalog_products p on p.id = r.product_id join shops s on s.id = r.shop_id where r.user_id = ${id} order by r.created_at`)},
      'reviewsStopped', ${list(sql`select created_at as "since", unblocked_at as "until" from review_blocks where user_id = ${id} order by created_at`)},
      'favorites', ${list(sql`select p.name as "product", f.created_at as "addedAt" from favorites f join catalog_products p on p.id = f.product_id where f.user_id = ${id} order by f.created_at`)},
      'keptToTryInTheApp', ${list(sql`select p.name as "product", t.created_at as "addedAt" from products_to_try t join catalog_products p on p.id = t.product_id where t.user_id = ${id} order by t.created_at`)},
      'followedShops', ${list(sql`select s.name as "shop", f.created_at as "since" from followed_shops f join shops s on s.id = f.shop_id where f.user_id = ${id} order by f.created_at`)},
      'viewedProducts', ${list(sql`select p.name as "product", w.viewed_at as "viewedAt" from recently_viewed w join catalog_products p on p.id = w.product_id where w.user_id = ${id} order by w.viewed_at`)},
      'viewedShops', ${list(sql`select s.name as "shop", w.viewed_at as "viewedAt" from viewed_shops w join shops s on s.id = w.shop_id where w.user_id = ${id} order by w.viewed_at`)},
      'shop', ${list(sql`select m.role, m.created_at as "joinedAt", m.daily_email as "dailyEmail", s.name, s.status, s.created_at as "createdAt",
          case when m.role = 'owner' then json_build_object('about', s.bio, 'phone', s.phone, 'whatsapp', s.whatsapp, 'instagram', s.instagram, 'city', s.city_id, 'returnPolicyAcceptedAt', s.return_policy_accepted_at,
            'badgeRequests', (select coalesce(json_agg(json_build_object('documents', (select json_agg(d->>'kind') from jsonb_array_elements(sv.documents) d), 'status', sv.status, 'at', sv.created_at)), '[]'::json) from shop_verifications sv where sv.shop_id = s.id)) end as "details"
        from shop_members m join shops s on s.id = m.shop_id where m.user_id = ${id}`)},
      'messagesWithShops', ${list(sql`select s.name as "shop", c.created_at as "since", c.buyer_blocked_at as "blockedByYouAt",
          (select coalesce(json_agg(json_build_object('from', case m.sent_from when 'buyer' then 'you' else 'shop' end, 'text', case when m.removed_at is null then m.text end, 'brings', nullif(m.kind, 'text'), 'details', case when m.removed_at is null then m.extra #- '{file,path}' end, 'photo', case when m.kind = 'photo' and m.sent_from = 'buyer' then 'photos/message-' || m.id || '.jpg' end, 'at', m.created_at) order by m.created_at), '[]'::json) from shop_messages m where m.chat_id = c.id) as "messages"
        from shop_chats c join shops s on s.id = c.shop_id where c.user_id = ${id} order by c.created_at`)},
      'answersForYourShop', ${list(sql`select m.text, m.created_at as "at" from shop_messages m where m.sender_id = ${id} and m.sent_from = 'shop' order by m.created_at`)},
      'suggestedCorrections', ${list(sql`select p.name as "product", pc.changes, pc.note, pc.status, pc.created_at as "createdAt" from product_corrections pc join catalog_products p on p.id = pc.product_id where pc.user_id = ${id} order by pc.created_at`)},
      'notifications', ${list(sql`select data - 'memberName' as "about", read_at as "readAt", created_at as "sentAt" from notifications where user_id = ${id} order by created_at`)},
      'devices', ${list(sql`select platform, locale as "language", time_zone as "timeZone", created_at as "addedAt", updated_at as "updatedAt" from push_devices where user_id = ${id}`)},
      'activity', ${list(sql`select name, props as "details", created_at as "at" from events where user_id = ${id} order by created_at`)},
      'aiReadings', ${list(sql`select kind, created_at as "at" from ai_reads where user_id = ${id} order by created_at`)}
    )::text as data`);
  const personal = rows[0]?.data;
  if (!personal) return null;
  // Two JSON objects joined into one, as text: `{…a}` and `{…b}` become `{…a,…b}`.
  const data = `${personal.slice(0, personal.lastIndexOf("}"))},${shopping.rows[0].data.slice(shopping.rows[0].data.indexOf("{") + 1)}`;
  // JPEG, large enough to keep; the addresses work for 15 minutes, and the page asks again each time.
  return { data, images: images.rows.map(({ file, path }) => ({ file, url: signedOriginalUrl(path, "w-2048,c-at_max,q-90,f-jpg") })) };
}
