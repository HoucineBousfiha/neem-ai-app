// Server-only: the shop of the signed-in account ("Open your shop" / "My shop", PLAN.md 7.2). Any
// signed-in user can open one; an account belongs to at most one shop. Sending the form puts a new
// or rejected shop in the admins' review queue; an approved shop keeps its approval when it edits.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { dailyEmailsOn } from "@/lib/server/marketplace/daily-email";
import { type MyVerification, shopVerification } from "@/lib/server/marketplace/verification";
import {
  type CleanShopForm,
  type DeliveryZone,
  type LocalizedText,
  type ShopStatus,
  slugify,
  slugWithSuffix,
  statusAfterSave,
} from "@/shared/marketplace";

export type MyShop = {
  slug: string;
  name: string;
  cityId: string | null;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  bio: LocalizedText;
  status: ShopStatus;
  /** Why an admin turned the shop down (shown to the owner, who can fix it and send it again). */
  reviewNote: string | null;
  verified: boolean;
  /** Where the Verified badge request stands (owner only; staff get "none"). */
  verification: MyVerification;
  returnPolicyAccepted: boolean;
  submittedAt: string | null;
  zones: DeliveryZone[];
  role: "owner" | "staff";
  /** Whether this member gets the morning email; null while Neem sends none (the setting isn't shown). */
  dailyEmail: boolean | null;
};

/** The cities a shop can choose (active ones). */
export async function activeCityIds(): Promise<Set<string>> {
  const { rows } = await db.execute<{ id: string }>(sql`select id from cities where active`);
  return new Set(rows.map((row) => row.id));
}

/** The account's shop, or null when it runs none. */
export async function readMyShop(userId: string): Promise<MyShop | null> {
  const { rows } = await db.execute<{
    id: string;
    slug: string;
    name: string;
    city_id: string | null;
    phone: string | null;
    whatsapp: string | null;
    instagram: string | null;
    bio: LocalizedText;
    status: ShopStatus;
    review_note: string | null;
    verified_at: string | null;
    return_policy_accepted_at: string | null;
    submitted_at: string | null;
    role: "owner" | "staff";
    daily_email: boolean;
  }>(sql`
    select s.id, s.slug, s.name, s.city_id, s.phone, s.whatsapp, s.instagram, s.bio, s.status, s.review_note,
      s.verified_at, s.return_policy_accepted_at, s.submitted_at, m.role, m.daily_email
    from shop_members m join shops s on s.id = m.shop_id
    where m.user_id = ${userId}
    limit 1`);
  const shop = rows[0];
  if (!shop) return null;
  const zones = await db.execute<{ city_id: string; fee: number; free_over: number | null; eta_days: number | null }>(sql`
    select z.city_id, z.fee, z.free_over, z.eta_days
    from shop_delivery_zones z join cities c on c.id = z.city_id
    where z.shop_id = ${shop.id}::uuid
    order by c.sort_order`);
  return {
    slug: shop.slug,
    name: shop.name,
    cityId: shop.city_id,
    phone: shop.phone,
    whatsapp: shop.whatsapp,
    instagram: shop.instagram,
    bio: shop.bio ?? {},
    status: shop.status,
    reviewNote: shop.review_note,
    verified: shop.verified_at !== null,
    verification:
      shop.role === "owner"
        ? await shopVerification(shop.id, shop.verified_at !== null)
        : { state: shop.verified_at !== null ? "approved" : "none", note: null, submittedAt: null },
    returnPolicyAccepted: shop.return_policy_accepted_at !== null,
    submittedAt: shop.submitted_at ? new Date(shop.submitted_at).toISOString() : null,
    zones: zones.rows.map((zone) => ({ cityId: zone.city_id, fee: zone.fee, freeOver: zone.free_over, etaDays: zone.eta_days })),
    role: shop.role,
    dailyEmail: dailyEmailsOn ? shop.daily_email : null,
  };
}

export type SaveShopResult = { status: "saved"; shop: MyShop } | { status: "staff" } | { status: "suspended" };

/**
 * Opens the account's shop, or saves its owner's changes, in one transaction: the profile, the owner
 * membership (on opening) and the delivery zones, replaced as a whole. Sending the same form again
 * changes nothing, so a retry after a lost answer is safe. The bio is kept in the language it was
 * written in.
 */
export async function saveMyShop(userId: string, form: CleanShopForm, locale: keyof LocalizedText): Promise<SaveShopResult> {
  const current = await db.execute<{ id: string; status: ShopStatus; role: "owner" | "staff"; bio: LocalizedText }>(sql`
    select s.id, s.status, m.role, s.bio from shop_members m join shops s on s.id = m.shop_id where m.user_id = ${userId} limit 1`);
  const existing = current.rows[0] ?? null;
  if (existing && existing.role !== "owner") return { status: "staff" };
  const next = statusAfterSave(existing?.status ?? null);
  if (!next) return { status: "suspended" };

  const bio: LocalizedText = { ...(existing?.bio ?? {}), [locale]: form.bio || undefined };
  const sendsForReview = next === "pending" && existing?.status !== "pending";

  await db.transaction(async (tx) => {
    let shopId = existing?.id;
    if (!shopId) {
      const { rows } = await tx.execute<{ id: string }>(sql`
        insert into shops (slug, name, bio, city_id, phone, whatsapp, instagram, status, return_policy_accepted_at, submitted_at)
        values (gen_random_uuid()::text, ${form.name}, ${JSON.stringify(bio)}::jsonb, ${form.cityId}, ${form.phone}, ${form.whatsapp},
          ${form.instagram}, 'pending', now(), now())
        returning id`);
      shopId = rows[0]!.id;
      // The slug comes from the name plus part of the id, so it is unique without a lookup.
      await tx.execute(sql`update shops set slug = ${slugWithSuffix(slugify(form.name, 50), shopId.slice(0, 6))} where id = ${shopId}::uuid`);
      await tx.execute(sql`insert into shop_members (shop_id, user_id, role) values (${shopId}::uuid, ${userId}, 'owner')`);
    } else {
      await tx.execute(sql`
        update shops set name = ${form.name}, bio = ${JSON.stringify(bio)}::jsonb, city_id = ${form.cityId}, phone = ${form.phone},
          whatsapp = ${form.whatsapp}, instagram = ${form.instagram}, status = ${next},
          return_policy_accepted_at = coalesce(return_policy_accepted_at, now()),
          submitted_at = case when ${sendsForReview} then now() else submitted_at end,
          review_note = case when ${sendsForReview} then null else review_note end,
          updated_at = now()
        where id = ${shopId}::uuid`);
      await tx.execute(sql`delete from shop_delivery_zones where shop_id = ${shopId}::uuid`);
    }
    for (const zone of form.zones) {
      await tx.execute(sql`
        insert into shop_delivery_zones (shop_id, city_id, fee, free_over, eta_days)
        values (${shopId}::uuid, ${zone.cityId}, ${zone.fee}, ${zone.freeOver}, ${zone.etaDays})`);
    }
  });

  return { status: "saved", shop: (await readMyShop(userId))! };
}
