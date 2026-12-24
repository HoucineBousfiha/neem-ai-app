// Server-only: a shop's team (PLAN.md 7.2). The owner invites staff with a link (a random token,
// only its hash stored, working for INVITE_DAYS and once), sees the team, takes links back and
// removes staff; staff can leave. Joining needs an account that runs no shop yet (one shop per
// account). What staff may do is enforced where it happens: settings, team and verification check
// the owner role; products, offers and orders take any member (memberShop).

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { recordNotification } from "@/lib/server/notifications";
import { hashInviteToken, newOrderToken } from "@/lib/server/public-access";
import { INVITE_DAYS, MAX_OPEN_INVITES, MAX_TEAM, memberName } from "@/shared/marketplace";

export type TeamMember = {
  userId: string;
  /** "Salma T.", or null when the account has no name (the app writes "Team member"). */
  name: string | null;
  role: "owner" | "staff";
  joinedAt: string;
  you: boolean;
};
export type TeamInvite = { id: string; createdAt: string; expiresAt: string };
export type Team = { members: TeamMember[]; invites: TeamInvite[]; maxTeam: number };

type OwnerShop = { id: string; name: string; status: string };

/** The shop the account owns, or why not: staff, or no shop. */
async function ownedShop(userId: string): Promise<OwnerShop | "staff" | null> {
  const { rows } = await db.execute<OwnerShop & { role: "owner" | "staff" }>(sql`
    select s.id, s.name, s.status, m.role from shop_members m join shops s on s.id = m.shop_id where m.user_id = ${userId} limit 1`);
  const row = rows[0];
  if (!row) return null;
  return row.role === "owner" ? { id: row.id, name: row.name, status: row.status } : "staff";
}

const iso = (value: Date | string) => new Date(value).toISOString();

async function readTeam(shopId: string, userId: string): Promise<Team> {
  const [members, invites] = await Promise.all([
    db.execute<{ user_id: string; first_name: string | null; last_name: string | null; role: "owner" | "staff"; joined_at: Date | string }>(sql`
      select m.user_id, u.first_name, u.last_name, m.role, m.created_at as joined_at
      from shop_members m join users u on u.id = m.user_id
      where m.shop_id = ${shopId}::uuid
      order by m.role = 'owner' desc, m.created_at asc`),
    db.execute<{ id: string; created_at: Date | string; expires_at: Date | string }>(sql`
      select id, created_at, expires_at from shop_invites
      where shop_id = ${shopId}::uuid and used_at is null and expires_at > now()
      order by created_at desc`),
  ]);
  return {
    members: members.rows.map((row) => ({
      userId: row.user_id,
      name: memberName(row.first_name, row.last_name),
      role: row.role,
      joinedAt: iso(row.joined_at),
      you: row.user_id === userId,
    })),
    invites: invites.rows.map((row) => ({ id: row.id, createdAt: iso(row.created_at), expiresAt: iso(row.expires_at) })),
    maxTeam: MAX_TEAM,
  };
}

export type TeamResult<T> = { status: "ok"; value: T } | { status: "not_owner" } | { status: "suspended" } | { status: "full" } | { status: "not_found" };

/** The owner's view of the team: members (owner first) and the links still waiting. */
export async function teamOf(userId: string): Promise<TeamResult<Team>> {
  const shop = await ownedShop(userId);
  if (!shop || shop === "staff") return { status: "not_owner" };
  return { status: "ok", value: await readTeam(shop.id, userId) };
}

/**
 * A new invitation link for staff. Refused when the team (with the links waiting) is full or too
 * many links wait, and while the shop is suspended. The token is returned once; only its hash stays.
 */
export async function createInvite(userId: string): Promise<TeamResult<{ token: string; invite: TeamInvite }>> {
  const shop = await ownedShop(userId);
  if (!shop || shop === "staff") return { status: "not_owner" };
  if (shop.status === "suspended") return { status: "suspended" };
  const { rows } = await db.execute<{ members: number; invites: number }>(sql`
    select (select count(*)::int from shop_members where shop_id = ${shop.id}::uuid) as members,
      (select count(*)::int from shop_invites where shop_id = ${shop.id}::uuid and used_at is null and expires_at > now()) as invites`);
  const counts = rows[0]!;
  if (counts.invites >= MAX_OPEN_INVITES || counts.members + counts.invites >= MAX_TEAM) return { status: "full" };
  const token = newOrderToken();
  const { rows: created } = await db.execute<{ id: string; created_at: Date | string; expires_at: Date | string }>(sql`
    insert into shop_invites (shop_id, token_hash, role, created_by, expires_at)
    values (${shop.id}::uuid, ${await hashInviteToken(token)}, 'staff', ${userId}, now() + make_interval(days => ${INVITE_DAYS}))
    returning id, created_at, expires_at`);
  const row = created[0]!;
  return { status: "ok", value: { token, invite: { id: row.id, createdAt: iso(row.created_at), expiresAt: iso(row.expires_at) } } };
}

/** The owner takes back a link not used yet (it stops working). Taking it back twice is fine. */
export async function revokeInvite(userId: string, inviteId: string): Promise<TeamResult<null>> {
  const shop = await ownedShop(userId);
  if (!shop || shop === "staff") return { status: "not_owner" };
  await db.execute(sql`delete from shop_invites where id = ${inviteId}::uuid and shop_id = ${shop.id}::uuid and used_at is null`);
  return { status: "ok", value: null };
}

/**
 * Someone leaves the team: the owner removes a staff member, or staff remove themselves. The owner
 * can't leave (the shop needs one). Removing someone already gone is fine.
 */
export async function removeMember(userId: string, memberId: string): Promise<TeamResult<null>> {
  if (memberId === userId) {
    const { rows } = await db.execute<{ shop_id: string }>(sql`
      delete from shop_members where user_id = ${userId} and role = 'staff' returning shop_id`);
    if (rows.length === 0) {
      const shop = await ownedShop(userId);
      return shop && shop !== "staff" ? { status: "not_owner" } : { status: "ok", value: null };
    }
    return { status: "ok", value: null };
  }
  const shop = await ownedShop(userId);
  if (!shop || shop === "staff") return { status: "not_owner" };
  const { rows } = await db.execute<{ user_id: string }>(sql`
    delete from shop_members where shop_id = ${shop.id}::uuid and user_id = ${memberId} and role = 'staff' returning user_id`);
  if (rows[0]) await recordNotification(memberId, `shop-team:removed:${shop.id}:${Date.now()}`, { kind: "shop_team", event: "removed", shopName: shop.name, memberName: null });
  return { status: "ok", value: null };
}

export type InvitePreview = { state: "open" | "used" | "expired"; shop: { name: string; slug: string; cityId: string | null } };

/** What a link opens to, before signing in: the shop's name, and whether the link still works. */
export async function invitePreview(token: string): Promise<InvitePreview | null> {
  const { rows } = await db.execute<{ name: string; slug: string; city_id: string | null; used_at: Date | null; expired: boolean; status: string }>(sql`
    select s.name, s.slug, s.city_id, s.status, i.used_at, i.expires_at <= now() as expired
    from shop_invites i join shops s on s.id = i.shop_id
    where i.token_hash = ${await hashInviteToken(token)}`);
  const row = rows[0];
  if (!row) return null;
  return {
    state: row.used_at ? "used" : row.expired || row.status === "suspended" ? "expired" : "open",
    shop: { name: row.name, slug: row.slug, cityId: row.city_id },
  };
}

export type AcceptResult =
  | { status: "joined"; repeat: boolean; shopName: string }
  | { status: "not_found" }
  | { status: "used" }
  | { status: "expired" }
  | { status: "has_shop" }
  | { status: "full" };

/**
 * The signed-in account joins the team as staff, using up the link. Opening the same link again
 * after joining is a success; an account already in a shop can't join another.
 */
export async function acceptInvite(userId: string, token: string): Promise<AcceptResult> {
  const hash = await hashInviteToken(token);
  const result = await db.transaction(async (tx): Promise<AcceptResult & { notify?: { owner: string; shopId: string } }> => {
    const { rows } = await tx.execute<{ id: string; shop_id: string; name: string; status: string; used_by: string | null; expired: boolean; created_by: string }>(sql`
      select i.id, i.shop_id, s.name, s.status, i.used_by, i.expires_at <= now() as expired, i.created_by
      from shop_invites i join shops s on s.id = i.shop_id
      where i.token_hash = ${hash}
      for update of i`);
    const invite = rows[0];
    if (!invite) return { status: "not_found" };
    if (invite.used_by === userId) return { status: "joined", repeat: true, shopName: invite.name };
    if (invite.used_by) return { status: "used" };
    if (invite.expired || invite.status === "suspended") return { status: "expired" };
    const { rows: current } = await tx.execute<{ shop_id: string }>(sql`select shop_id from shop_members where user_id = ${userId}`);
    if (current[0]) return { status: "has_shop" };
    const { rows: counted } = await tx.execute<{ n: number }>(sql`select count(*)::int as n from shop_members where shop_id = ${invite.shop_id}::uuid`);
    if (counted[0]!.n >= MAX_TEAM) return { status: "full" };
    await tx.execute(sql`
      insert into shop_members (shop_id, user_id, role, invited_by) values (${invite.shop_id}::uuid, ${userId}, 'staff', ${invite.created_by})`);
    await tx.execute(sql`update shop_invites set used_by = ${userId}, used_at = now() where id = ${invite.id}::uuid`);
    return { status: "joined", repeat: false, shopName: invite.name, notify: { owner: invite.created_by, shopId: invite.shop_id } };
  });
  if (result.status === "joined" && result.notify) {
    const { rows } = await db.execute<{ first_name: string | null; last_name: string | null }>(sql`select first_name, last_name from users where id = ${userId}`);
    const { rows: owners } = await db.execute<{ user_id: string }>(sql`select user_id from shop_members where shop_id = ${result.notify.shopId}::uuid and role = 'owner'`);
    const name = memberName(rows[0]?.first_name ?? null, rows[0]?.last_name ?? null);
    for (const owner of owners) {
      await recordNotification(owner.user_id, `shop-team:joined:${result.notify.shopId}:${userId}`, { kind: "shop_team", event: "joined", shopName: result.shopName, memberName: name });
    }
  }
  if (result.status === "joined") return { status: "joined", repeat: result.repeat, shopName: result.shopName };
  return result;
}
