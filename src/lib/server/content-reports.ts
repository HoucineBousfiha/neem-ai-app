// Server-only: everything people report (PLAN.md 7.11). A report is kept here for the admin dashboard
// and is in Sentry too: the app sends it there itself (device, screenshot, replay), this does it for the
// website. What was reported is read from the database at that moment, never taken from the sender.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { ReportedContent } from "@/db/schema";
import type { ProductExtraction } from "@/lib/product-analysis";
import { logAdminAction } from "@/lib/server/admin";
import { publicImageUrl, signedImageUrl } from "@/lib/server/imagekit";
import { setCatalogVisibility } from "@/lib/server/marketplace/admin-catalog";
import { setReviewVisibility } from "@/lib/server/marketplace/admin-reviews";
import { actOnShop } from "@/lib/server/marketplace/admin-shops";
import { removeMessage } from "@/lib/server/marketplace/chats";
import { blockOf } from "@/lib/server/marketplace/review-blocks";
import { findScan } from "@/lib/server/product-scans";
import { reportScan, resolveScanReport } from "@/lib/server/scan-reports";
import { sendFeedback } from "@/lib/server/sentry";
import { decisionsFor, memberName, type Report, type ReportDecision, type ReportIssue, type ReportKind, reportTags, reviewerName, upheld } from "@/shared/marketplace";

type Reporter = { userId: string; guestId: null } | { userId: null; guestId: string };
type Subject = { id: string | null; seen: ReportedContent; scanReportId?: string | null };

/** How many of a conversation's last messages Neem reads when it is reported. */
const CHAT_REPORT_LINES = 40;
/** A message in words for the admin, with what it brought. SQL over `m` (the message) and `p` (its product). */
const CHAT_WORDS = sql`concat_ws(' ', case m.kind when 'photo' then '[photo]' when 'file' then '[document: ' || coalesce(m.extra->'file'->>'name', 'gone') || ']'
  when 'product' then '[product]' when 'simulate' then '[suggests a simulation]' when 'wish' then '[looking for: ' || (m.extra->'wish'->>'concerns') || ']' when 'answer' then '[answer from the shop''s data]' end,
  case when p.id is not null then '«' || p.name || '»' end, nullif(m.text, ''))`;

/** What the report is about, as it is now; null when it doesn't exist or isn't the person's own. */
async function readSubject({ kind, subject, issue, note, day }: Report, userId: string | null): Promise<Subject | null> {
  if (kind === "general") return { id: null, seen: {} };
  if (kind === "product") {
    const { rows } = await db.execute<{ id: string; title: string; by: string; image: string | null }>(sql`
      select p.id, p.name as title, b.name as by, p.images->0->>'path' as image from catalog_products p join brands b on b.id = p.brand_id where p.slug = ${subject}`);
    return rows[0] ? { id: rows[0].id, seen: { title: rows[0].title, by: rows[0].by, image: rows[0].image } } : null;
  }
  if (kind === "shop") {
    const { rows } = await db.execute<{ id: string; name: string; bio: Record<string, string> }>(sql`select id, name, bio from shops where slug = ${subject}`);
    return rows[0] ? { id: rows[0].id, seen: { title: rows[0].name, text: rows[0].bio.fr ?? rows[0].bio.en ?? rows[0].bio.ar ?? null } } : null;
  }
  if (kind === "review") {
    const { rows } = await db.execute<{ id: string; text: string | null; rating: number; title: string; contact_name: string }>(sql`
      select r.id, r.text, r.product_rating as rating, p.name as title, o.contact_name
      from reviews r join order_items oi on oi.id = r.order_item_id join orders o on o.id = oi.order_id join catalog_products p on p.id = r.product_id
      where r.id = ${subject}::uuid`);
    const review = rows[0];
    return review ? { id: review.id, seen: { title: review.title, by: reviewerName(review.contact_name), text: review.text, rating: review.rating } } : null;
  }
  if (!userId || !subject) return null;
  // One of the two who write, about the other's message.
  if (kind === "message") {
    const { rows } = await db.execute<{ id: string; text: string; photo: string | null; sent_from: "buyer" | "shop"; shop: string; first_name: string | null; last_name: string | null }>(sql`
      select m.id, ${CHAT_WORDS} as text, case when m.kind = 'photo' then m.extra->'file'->>'path' end as photo, m.sent_from, s.name as shop, u.first_name, u.last_name
      from shop_messages m left join catalog_products p on p.id = m.product_id join shop_chats c on c.id = m.chat_id join shops s on s.id = c.shop_id join users u on u.id = c.user_id
      where m.id = ${subject}::uuid and case m.sent_from when 'shop' then c.user_id = ${userId} else exists (select 1 from shop_members t where t.shop_id = c.shop_id and t.user_id = ${userId}) end`);
    const message = rows[0];
    return message ? { id: message.id, seen: { by: message.sent_from === "shop" ? message.shop : memberName(message.first_name, message.last_name), text: message.text, image: message.photo } } : null;
  }
  // The whole conversation, as either of the two has it: its last messages, about the other side.
  if (kind === "chat") {
    const { rows } = await db.execute<{ id: string; mine: "buyer" | "shop"; shop: string; first_name: string | null; last_name: string | null; lines: { from: "buyer" | "shop"; text: string }[] | null }>(sql`
      select c.id, case when c.user_id = ${userId} then 'buyer' else 'shop' end as mine, s.name as shop, u.first_name, u.last_name,
        (select json_agg(json_build_object('from', l.sent_from, 'text', l.text) order by l.created_at, l.id) from (
          select m.id, m.sent_from, m.created_at, ${CHAT_WORDS} as text from shop_messages m left join catalog_products p on p.id = m.product_id
          where m.chat_id = c.id and m.removed_at is null order by m.created_at desc, m.id desc limit ${CHAT_REPORT_LINES}) l) as lines
      from shop_chats c join shops s on s.id = c.shop_id join users u on u.id = c.user_id
      where c.id = ${subject}::uuid and (c.user_id = ${userId} or exists (select 1 from shop_members t where t.shop_id = c.shop_id and t.user_id = ${userId}))`);
    const chat = rows[0];
    if (!chat) return null;
    const buyer = memberName(chat.first_name, chat.last_name) ?? "Buyer";
    return { id: chat.id, seen: { by: chat.mine === "buyer" ? chat.shop : buyer, text: (chat.lines ?? []).map((line) => `${line.from === "shop" ? chat.shop : buyer}: ${line.text}`).join("\n") } };
  }
  // The rest is the person's own.
  if (kind === "simulation" || kind === "summary") {
    const shown = day ?? 90;
    const { rows } = await db.execute<{ id: string; title: string | null; by: string | null; summaries: Record<string, string> | null; image: string | null }>(sql`
      select s.id, s.product_snapshot->>'name' as title, s.product_snapshot->>'brand' as by, s.summaries,
        (select f.image_path from simulation_frames f where f.simulation_id = s.id and f.day = ${shown} and f.status = 'completed') as image
      from simulations s where s.id = ${subject}::uuid and s.user_id = ${userId}`);
    const simulation = rows[0];
    if (!simulation) return null;
    const texts = kind === "summary" && day === null ? [30, 60, 90].map((one) => simulation.summaries?.[`day${one}`]) : [simulation.summaries?.[`day${shown}`]];
    return { id: simulation.id, seen: { title: simulation.title, by: simulation.by, text: texts.filter(Boolean).join("\n\n") || null, image: simulation.image, day: shown } };
  }
  if (kind === "profile") {
    const { rows } = await db.execute<{ id: string; concerns: { concern: string; severity: string }[] }>(sql`select id, concerns from skin_profiles where id = ${subject}::uuid and user_id = ${userId}`);
    return rows[0] ? { id: rows[0].id, seen: { text: rows[0].concerns.map((one) => `${one.concern}: ${one.severity}`).join("\n") } } : null;
  }
  if (kind === "assistant") {
    const { rows } = await db.execute<{ id: string; content: string }>(sql`
      select id, content from assistant_messages where id = ${subject}::uuid and user_id = ${userId} and role = 'assistant'`);
    return rows[0] ? { id: rows[0].id, seen: { text: rows[0].content } } : null;
  }
  const scan = await findScan(userId, subject);
  if (!scan) return null;
  const { brand, name, category, ingredients, claims, actives } = scan.extraction;
  const seen: ReportedContent = { title: name, by: brand };
  if (kind === "relevance") return { id: scan.id, seen: { ...seen, text: scan.relevance?.summary ?? null } };
  // Other people get this reading too: it is held back until it is checked.
  const scanReportId = await reportScan(scan, { issue: issue as Extract<ReportIssue, "product" | "inaccurate" | "offensive" | "other">, note });
  return { id: scan.id, scanReportId, seen: { ...seen, reading: readingOf({ brand, name, category, ingredients, claims, actives }) } };
}

const readingOf = ({ actives, ...rest }: Pick<ProductExtraction, "brand" | "name" | "category" | "ingredients" | "claims" | "actives">) => ({
  ...rest,
  actives: actives.map((active) => [active.name, active.strength].filter(Boolean).join(" ")),
});

/** Keeps a report. Sent twice it is one; reporting the same thing again replaces the one still waiting. */
export async function createReport(report: Report, { userId, guestId }: Reporter): Promise<"saved" | "not_found"> {
  const subject = await readSubject(report, userId);
  if (!subject) return "not_found";
  const { rows } = await db.execute<{ id: string }>(sql`
    insert into content_reports (id, user_id, guest_id, kind, subject_id, issue, note, seen, scan_report_id, locale, platform, app_version, sentry_ref)
    select ${report.id}::uuid, ${userId}::text, ${guestId}::text, ${report.kind}::text, ${subject.id}::uuid, ${report.issue}::text, ${report.note}::text, ${JSON.stringify(subject.seen)}::jsonb,
      ${subject.scanReportId ?? null}::uuid, ${report.locale}::text, ${report.platform}::text, ${report.appVersion}::text, ${report.id}::uuid
    where not exists (select 1 from content_reports where id = ${report.id}::uuid or sentry_ref = ${report.id}::uuid)
    on conflict (kind, subject_id, ${userId ? sql`user_id` : sql`guest_id`}) where status = 'open'
      do update set issue = excluded.issue, note = excluded.note, seen = excluded.seen, scan_report_id = coalesce(excluded.scan_report_id, content_reports.scan_report_id),
        locale = excluded.locale, platform = excluded.platform, app_version = excluded.app_version, sentry_ref = excluded.sentry_ref, created_at = now()
    returning id`);
  // Nothing new: a retry of one already kept.
  if (rows[0] && !report.inSentry)
    await sendFeedback({
      message: report.note ?? `[${report.kind}] ${report.issue}`,
      source: `report-${report.kind}`,
      userId,
      tags: reportTags(report),
    });
  return "saved";
}

// ─── The admin's side ───────────────────────────────────────────────────────────────────────────

export type AdminReportTab = "open" | "decided";
export type AdminReport = {
  /** The first report of the group: what a decision names. */
  id: string;
  kind: ReportKind;
  /** What was reported, as the first person saw it. */
  seen: Omit<ReportedContent, "image"> & { image: string | null };
  /** Where it stands now: a product's, shop's or review's status; null when it is gone or has none. */
  now: string | null;
  /** A review: its writer may write no more. */
  reviewerBlocked: boolean;
  /** To open it in its own section. */
  subject: { id: string | null; slug: string | null };
  /** An analysis other people get too, and the shared product. */
  scan: { kind: "scan" | "listing"; product: { id: string; name: string; slug: string | null } } | null;
  issues: ReportIssue[];
  lastAt: string;
  reports: { id: string; issue: ReportIssue; note: string | null; at: string; from: { name: string | null; email: string | null } | null; platform: string; appVersion: string | null; locale: string; sentryRef: string | null }[];
  decided: { decision: ReportDecision; note: string | null; by: string | null; at: string } | null;
};

/** What a report is about: a scanned product is one thing whoever scanned it. */
const GROUP = sql`coalesce(s.product_id, s.catalog_product_id, r.subject_id, r.id)`;
/** How many things wait for a decision (the overview's query). */
export const OPEN_REPORTS = sql`(select count(distinct (r.kind, ${GROUP})) from content_reports r left join product_scan_reports s on s.id = r.scan_report_id where r.status = 'open')`;

/** Reported things, each with everyone's reports: the ones waiting (oldest first), or the latest decided. */
export async function adminReports(tab: AdminReportTab): Promise<AdminReport[]> {
  const { rows } = await db.execute<{
    id: string;
    kind: ReportKind;
    subject_id: string | null;
    issue: ReportIssue;
    note: string | null;
    seen: ReportedContent;
    locale: string;
    platform: string;
    app_version: string | null;
    sentry_ref: string | null;
    created_at: string;
    decided_at: string | null;
    decision: ReportDecision | null;
    decision_note: string | null;
    decider: string | null;
    member: boolean;
    name: string | null;
    email: string | null;
    thing: string;
    now: string | null;
    reviewer_blocked: boolean;
    slug: string | null;
    scan_kind: "scan" | "listing" | null;
    scan_product: { id: string; name: string; slug: string | null } | null;
  }>(sql`
    select r.id, r.kind, r.subject_id, r.issue, r.note, r.seen, r.locale, r.platform, r.app_version, r.sentry_ref, r.created_at, r.decided_at, r.decision, r.decision_note,
      coalesce(nullif(concat_ws(' ', d.first_name, d.last_name), ''), d.email) as decider,
      u.id is not null as member, nullif(concat_ws(' ', u.first_name, u.last_name), '') as name, u.email, ${GROUP} as thing,
      coalesce(p.status::text, sh.status::text, rv.status::text, case when ms.id is null then null when ms.removed_at is null then 'visible' else 'hidden' end) as now, coalesce(p.slug, sh.slug) as slug,
      rv.id is not null and exists (select 1 from order_items oi join orders o on o.id = oi.order_id where oi.id = rv.order_item_id and exists (${blockOf})) as reviewer_blocked,
      case when r.status = 'open' and s.status <> 'open' then null when s.product_id is not null then 'scan' when s.catalog_product_id is not null then 'listing' end as scan_kind,
      case when s.product_id is not null then (select json_build_object('id', x.id, 'name', concat_ws(' ', x.brand, x.name), 'slug', null) from products x where x.id = s.product_id)
        when s.catalog_product_id is not null then (select json_build_object('id', x.id, 'name', b.name || ' ' || x.name, 'slug', x.slug) from catalog_products x join brands b on b.id = x.brand_id where x.id = s.catalog_product_id) end as scan_product
    from content_reports r
    left join product_scan_reports s on s.id = r.scan_report_id
    left join users u on u.id = r.user_id
    left join users d on d.id = r.decided_by
    left join catalog_products p on r.kind = 'product' and p.id = r.subject_id
    left join shops sh on r.kind = 'shop' and sh.id = r.subject_id
    left join reviews rv on r.kind = 'review' and rv.id = r.subject_id
    left join shop_messages ms on r.kind = 'message' and ms.id = r.subject_id
    where ${tab === "open" ? sql`r.status = 'open'` : sql`r.status <> 'open'`}
    order by ${tab === "open" ? sql`r.created_at asc` : sql`r.decided_at desc, r.created_at asc`}
    limit 300`);
  const groups = new Map<string, AdminReport>();
  for (const row of rows) {
    const at = new Date(row.created_at).toISOString();
    const key = `${row.kind}:${row.thing}:${row.decided_at ? new Date(row.decided_at).toISOString() : ""}`;
    let group = groups.get(key);
    if (!group) {
      const { image } = row.seen;
      group = {
        id: row.id,
        kind: row.kind,
        seen: { ...row.seen, image: image ? (row.kind === "product" ? publicImageUrl(image, "w-400,h-400,c-at_max,q-80") : signedImageUrl(image, 640)) : null },
        now: row.now,
        reviewerBlocked: row.reviewer_blocked,
        subject: { id: row.subject_id, slug: row.slug },
        scan: row.scan_kind && row.scan_product ? { kind: row.scan_kind, product: row.scan_product } : null,
        issues: [],
        lastAt: at,
        reports: [],
        decided: row.decision && row.decided_at ? { decision: row.decision, note: row.decision_note, by: row.decider, at: new Date(row.decided_at).toISOString() } : null,
      };
      groups.set(key, group);
    }
    if (!group.issues.includes(row.issue)) group.issues.push(row.issue);
    if (at > group.lastAt) group.lastAt = at;
    group.reports.push({ id: row.id, issue: row.issue, note: row.note, at, from: row.member ? { name: row.name, email: row.email } : null, platform: row.platform, appVersion: row.app_version, locale: row.locale, sentryRef: row.sentry_ref });
  }
  return [...groups.values()];
}

/**
 * Decides everything reported about the same thing. `remove` needs a reason and acts first, so a
 * report never says "hidden" about something that still shows. The same decision twice is a success.
 */
export async function decideReport(adminId: string, reportId: string, decision: ReportDecision, note: string | null): Promise<"done" | "not_found" | "not_allowed"> {
  const { rows } = await db.execute<{ kind: ReportKind; subject_id: string | null; status: string; decision: string | null; scan_report_id: string | null; scan_kind: "scan" | "listing" | null }>(sql`
    select r.kind, r.subject_id, r.status, r.decision, r.scan_report_id,
      case when s.status is distinct from 'open' then null when s.product_id is not null then 'scan' else 'listing' end as scan_kind
    from content_reports r left join product_scan_reports s on s.id = r.scan_report_id where r.id = ${reportId}::uuid`);
  const report = rows[0];
  if (!report) return "not_found";
  if (report.status !== "open") return report.decision === decision ? "done" : "not_allowed";
  if (!decisionsFor(report.kind, report.scan_kind).includes(decision)) return "not_allowed";

  if (decision === "remove") {
    const reason = note!;
    const id = report.subject_id!;
    const result = report.kind === "message" ? await removeMessage(adminId, id, reason) : report.kind === "review" ? await setReviewVisibility(adminId, id, "hide", reason) : report.kind === "product" ? await setCatalogVisibility(adminId, id, "hide", reason) : await actOnShop(adminId, id, "suspend", reason);
    if (result.status === "not_allowed") return "not_allowed";
  }
  if (report.scan_kind && (decision === "keep" || decision === "stop" || decision === "fixed")) {
    const result = await resolveScanReport(adminId, report.scan_report_id!, decision);
    if (result !== "done") return result;
  }
  await db.execute(sql`
    update content_reports set status = ${upheld(decision) ? "upheld" : "dismissed"}, decision = ${decision}, decision_note = ${note}, decided_by = ${adminId}, decided_at = now()
    where status = 'open' and ${
      report.scan_kind
        ? sql`scan_report_id in (select o.id from product_scan_reports o join product_scan_reports m on m.id = ${report.scan_report_id}::uuid and (o.product_id = m.product_id or o.catalog_product_id = m.catalog_product_id))`
        : report.subject_id
          ? sql`kind = ${report.kind} and subject_id = ${report.subject_id}::uuid`
          : sql`id = ${reportId}::uuid`
    }`);
  await logAdminAction(adminId, `report.${decision}`, { type: "content_report", id: reportId }, { kind: report.kind, ...(note && { reason: note }) });
  return "done";
}
