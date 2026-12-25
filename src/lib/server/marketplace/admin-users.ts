// Server-only: the admin dashboard's Users section (PLAN.md 7.2, website, English). Read-only: an
// admin finds an account (by email, name or Clerk id) to answer a buyer, a seller or a Plus member,
// and sees its plan, free simulation, activity, orders, returns and shop. Admin access itself is
// granted with `npm run admin`, never from the dashboard.

import { sql } from "drizzle-orm";

import { db } from "@/db";

export const ADMIN_USER_TABS = ["all", "sellers", "plus"] as const;
export type AdminUserTab = (typeof ADMIN_USER_TABS)[number];
export const isAdminUserTab = (value: unknown): value is AdminUserTab => ADMIN_USER_TABS.includes(value as AdminUserTab);

export type AdminUser = {
  id: string;
  name: string | null;
  email: string | null;
  locale: string | null;
  joinedAt: string;
  deletedAt: string | null;
  admin: boolean;
  plus: { active: boolean; period: string | null; expiresAt: string | null; store: string | null } | null;
  freeSimulation: { credit: "pending" | "granted" | "ineligible"; completedAt: string | null };
  scans: number;
  simulations: number;
  orders: { count: number; spent: number; lastAt: string | null; returns: number };
  shop: { slug: string; name: string; status: string; role: "owner" | "staff" } | null;
};

/** Accounts in one tab, newest first; `q` matches the email, the name or the Clerk id. */
export async function adminUsers(tab: AdminUserTab, q: string): Promise<AdminUser[]> {
  const text = q.trim().toLowerCase();
  const search = text
    ? sql`and (lower(u.email) like ${"%" + text + "%"} or lower(concat_ws(' ', u.first_name, u.last_name)) like ${"%" + text + "%"} or u.id = ${q.trim()})`
    : sql``;
  const filter =
    tab === "sellers"
      ? sql`and m.shop_id is not null`
      : tab === "plus"
        ? sql`and e.is_pro and (e.expires_at is null or e.expires_at > now())`
        : sql``;
  const { rows } = await db.execute<{
    id: string;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    locale: string | null;
    created_at: Date | string;
    deleted_at: Date | string | null;
    admin: boolean;
    is_pro: boolean | null;
    period: string | null;
    expires_at: Date | string | null;
    store: string | null;
    free_credit_status: AdminUser["freeSimulation"]["credit"];
    free_simulation_completed_at: Date | string | null;
    scans: number;
    simulations: number;
    orders: number;
    spent: number;
    last_order_at: Date | string | null;
    returns: number;
    shop_slug: string | null;
    shop_name: string | null;
    shop_status: string | null;
    role: "owner" | "staff" | null;
  }>(sql`
    select u.id, u.first_name, u.last_name, u.email, u.locale, u.created_at, u.deleted_at,
      exists (select 1 from admins a where a.user_id = u.id) as admin,
      e.is_pro, e.period, e.expires_at, e.store, u.free_credit_status, u.free_simulation_completed_at,
      (select count(*)::int from product_scans ps where ps.user_id = u.id) as scans,
      (select count(*)::int from simulations si where si.user_id = u.id) as simulations,
      coalesce(o.count, 0) as orders, coalesce(o.spent, 0) as spent, o.last_at as last_order_at,
      (select count(*)::int from return_requests r join orders ro on ro.id = r.order_id where ro.user_id = u.id) as returns,
      s.slug as shop_slug, s.name as shop_name, s.status as shop_status, m.role
    from users u
    left join entitlements e on e.user_id = u.id
    left join shop_members m on m.user_id = u.id
    left join shops s on s.id = m.shop_id
    left join lateral (
      select count(*)::int as count, coalesce(sum(total) filter (where status = 'delivered'), 0)::int as spent, max(created_at) as last_at
      from orders where user_id = u.id
    ) o on true
    where true ${search} ${filter}
    order by u.created_at desc
    limit 200`);
  const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());
  return rows.map((row) => ({
    id: row.id,
    name: [row.first_name, row.last_name].filter(Boolean).join(" ") || null,
    email: row.email,
    locale: row.locale,
    joinedAt: new Date(row.created_at).toISOString(),
    deletedAt: iso(row.deleted_at),
    admin: row.admin,
    plus:
      row.is_pro === null
        ? null
        : { active: row.is_pro && (row.expires_at === null || new Date(row.expires_at) > new Date()), period: row.period, expiresAt: iso(row.expires_at), store: row.store },
    freeSimulation: { credit: row.free_credit_status, completedAt: iso(row.free_simulation_completed_at) },
    scans: row.scans,
    simulations: row.simulations,
    orders: { count: row.orders, spent: row.spent, lastAt: iso(row.last_order_at), returns: row.returns },
    shop: row.shop_slug && row.shop_name && row.shop_status && row.role ? { slug: row.shop_slug, name: row.shop_name, status: row.shop_status, role: row.role } : null,
  }));
}
