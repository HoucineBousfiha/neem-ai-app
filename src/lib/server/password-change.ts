// Server-only, no imports so it's unit-tested directly.

/** A password change without the current password needs the account proven this recently (email code, or sign-in). */
export const RECENT_VERIFICATION_MINUTES = 10;

/** Mirrors Clerk Dashboard → User & authentication → Password → minimum length (and the app's PASSWORD_MIN_LENGTH). */
export const PASSWORD_MIN_LENGTH = 8;

export type PasswordChangeRequest = { currentPassword: string | null; newPassword: string };

/** The request body, or null when it isn't one. */
export function parsePasswordChange(body: Record<string, unknown> | null): PasswordChangeRequest | null {
  if (!body || typeof body.newPassword !== "string") return null;
  const current = typeof body.currentPassword === "string" && body.currentPassword.length > 0 ? body.currentPassword : null;
  return { currentPassword: current, newPassword: body.newPassword };
}

/**
 * How the change is allowed: with the current password (checked against Clerk), or without it when
 * the session's first factor was verified a moment ago (`fva[0]` minutes, from the session token).
 */
export function passwordChangeCheck(request: PasswordChangeRequest, firstFactorAgeMinutes: number | null): "checkCurrent" | "recentlyVerified" | "reverify" {
  if (request.currentPassword) return "checkCurrent";
  if (firstFactorAgeMinutes !== null && firstFactorAgeMinutes >= 0 && firstFactorAgeMinutes <= RECENT_VERIFICATION_MINUTES) return "recentlyVerified";
  return "reverify";
}
