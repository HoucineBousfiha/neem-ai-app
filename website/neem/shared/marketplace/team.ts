// Copied from src/shared/marketplace/team.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A shop's team (PLAN.md 7.2): one owner and staff who join by an invitation link. The owner does
// everything; staff run products, offers, stock and orders, not the shop's settings, team or badge.

/** How long an invitation link works. */
export const INVITE_DAYS = 7;
/** People on a team, the owner included. */
export const MAX_TEAM = 10;
/** Links waiting to be used at once. */
export const MAX_OPEN_INVITES = 5;

/** An invitation token: 32 random bytes as URL-safe base64 (only its hash is stored). */
export const isInviteToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export type InviteState = "open" | "used" | "expired";

/** Whether a link can still be used. */
export const inviteState = (invite: { usedAt: Date | null; expiresAt: Date }, now: Date): InviteState =>
  invite.usedAt ? "used" : invite.expiresAt.getTime() <= now.getTime() ? "expired" : "open";

/** The link the owner shares: the website's join page, which hands over to the app. */
export const inviteLink = (websiteUrl: string, token: string) => `${websiteUrl.replace(/\/+$/, "")}/join/${token}`;

/** A token found in a pasted link (website or app) or on its own; null when there is none. */
export function inviteTokenIn(text: string): string | null {
  const match = text.trim().match(/(?:^|\/join\/)([A-Za-z0-9_-]{43})(?:[/?#\s]|$)/);
  return match ? match[1]! : null;
}

/** "Salma Tazi" → "Salma T.", for the team list; null names give null (the app writes "Team member"). */
export function memberName(firstName: string | null, lastName: string | null) {
  const first = firstName?.trim();
  const last = lastName?.trim();
  if (!first && !last) return null;
  return [first, last ? `${Array.from(last)[0]!.toLocaleUpperCase()}.` : null].filter(Boolean).join(" ");
}
