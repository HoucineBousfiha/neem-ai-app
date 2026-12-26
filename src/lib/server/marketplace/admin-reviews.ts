// Server-only: the admin dashboard's Reviews section (PLAN.md 7.2, website, English). Admins read
// the latest reviews and hide one that breaks the rules (insults, personal data, not about the
// product), or show it again. A hidden review counts nowhere: the shop's rating is recomputed in
// the same transaction, and the product's rating is computed from visible reviews when read. Each
// step, with its reason, goes in the audit trail.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { logAdminAction } from "@/lib/server/admin";
import { reviewerName } from "@/shared/marketplace";

import { blockOf } from "./review-blocks";
import { refreshShopRating } from "./reviews-rating";

export const ADMIN_REVIEW_TABS = ["visible", "hidden", "blocked"] as const;
export type AdminReviewTab = (typeof ADMIN_REVIEW_TABS)[number];
export const isAdminReviewTab = (value: unknown): value is AdminReviewTab => ADMIN_REVIEW_TABS.includes(value as AdminReviewTab);

export type AdminReview = {
  id: string;
  status: "visible" | "hidden";
  productRating: number;
  shopRating: number;
  text: string | null;
  locale: string;
  reviewer: string;
  product: { slug: string; name: string; brand: string };
  shop: { slug: string; name: string };
  orderNumber: string;
  createdAt: string;
  /** Why it was hidden, from the audit trail. */
  hiddenReason: string | null;
  /** The person who wrote it may write no more, and why. */
  blocked: { reason: string; at: string } | null;
  /** Their other reviews people still see. */
  others: number;
};

/** The latest reviews in one tab, newest first (`blocked`: those of people who may write no more); `withText` keeps those with words only. */
export async function adminReviews(tab: AdminReviewTab, withText: boolean, q = ""): Promise<AdminReview[]> {
  const like = `%${q.trim().toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
  const search = q.trim() ? sql`and (lower(b.name || ' ' || p.name) like ${like} or lower(s.name) like ${like} or lower(r.text) like ${like} or lower(o.number) like ${like})` : sql``;
  const { rows } = await db.execute<{
    id: string;
    status: "visible" | "hidden";
    product_rating: number;
    shop_rating: number;
    text: string | null;
    locale: string;
    contact_name: string;
    product_slug: string;
    product_name: string;
    brand: string;
    shop_slug: string;
    shop_name: string;
    number: string;
    created_at: Date | string;
    hidden_reason: string | null;
    block_reason: string | null;
    blocked_at: Date | string | null;
    others: number;
  }>(sql`
    select r.id, r.status, r.product_rating, r.shop_rating, r.text, r.locale, o.contact_name, p.slug as product_slug, p.name as product_name,
      b.name as brand, s.slug as shop_slug, s.name as shop_name, o.number, r.created_at,
      case when r.status = 'hidden' then (select a.details->>'reason' from admin_actions a
        where a.subject_type = 'review' and a.subject_id = r.id::text and a.action = 'review.hide' order by a.created_at desc limit 1) end as hidden_reason,
      block.reason as block_reason, block.created_at as blocked_at,
      (select count(*)::int from reviews r2 join order_items oi2 on oi2.id = r2.order_item_id join orders o2 on o2.id = oi2.order_id
        where r2.id <> r.id and r2.status = 'visible' and (o2.phone = o.phone or o2.user_id = o.user_id)) as others
    from reviews r
    join order_items oi on oi.id = r.order_item_id
    join orders o on o.id = oi.order_id
    join catalog_products p on p.id = r.product_id
    join brands b on b.id = p.brand_id
    join shops s on s.id = r.shop_id
    left join lateral (${blockOf}) block on true
    where ${tab === "blocked" ? sql`block.reason is not null` : sql`r.status = ${tab}`} ${withText ? sql`and coalesce(r.text, '') <> ''` : sql``} ${search}
    order by r.created_at desc
    limit 100`);
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    productRating: row.product_rating,
    shopRating: row.shop_rating,
    text: row.text,
    locale: row.locale,
    reviewer: reviewerName(row.contact_name),
    product: { slug: row.product_slug, name: row.product_name, brand: row.brand },
    shop: { slug: row.shop_slug, name: row.shop_name },
    orderNumber: row.number,
    createdAt: new Date(row.created_at).toISOString(),
    hiddenReason: row.hidden_reason,
    blocked: row.block_reason === null ? null : { reason: row.block_reason, at: new Date(row.blocked_at!).toISOString() },
    others: row.others,
  }));
}

export type ReviewActionResult = { status: "done"; repeat: boolean } | { status: "not_found" };

/** Hides a review or shows it again, with the admin's reason. Asking for its current state is a success. */
export async function setReviewVisibility(adminId: string, reviewId: string, action: "hide" | "show", reason: string): Promise<ReviewActionResult> {
  const next = action === "hide" ? "hidden" : "visible";
  const result = await db.transaction(async (tx): Promise<ReviewActionResult> => {
    const { rows } = await tx.execute<{ status: string; shop_id: string }>(sql`select status, shop_id from reviews where id = ${reviewId}::uuid for update`);
    const review = rows[0];
    if (!review) return { status: "not_found" };
    if (review.status === next) return { status: "done", repeat: true };
    await tx.execute(sql`update reviews set status = ${next} where id = ${reviewId}::uuid`);
    await refreshShopRating(tx, review.shop_id);
    return { status: "done", repeat: false };
  });
  if (result.status === "done" && !result.repeat) await logAdminAction(adminId, `review.${action}`, { type: "review", id: reviewId }, { reason });
  return result;
}
