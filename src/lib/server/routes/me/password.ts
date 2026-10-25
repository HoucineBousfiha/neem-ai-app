import { isClerkAPIResponseError } from "@clerk/backend/errors";

import { authenticateWithVerification, clerk, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { parsePasswordChange, PASSWORD_MIN_LENGTH, passwordChangeCheck } from "@/lib/server/password-change";

/**
 * Changes the signed-in user's password (Edit profile → Change password), with the current password
 * or, when it's forgotten, right after a reverification by email code. Every other session is signed
 * out. Errors carry Clerk's codes (form_password_incorrect, form_password_pwned…), which the app
 * already translates; "reverification_required" sends it back to the email code.
 */
export async function POST(request: Request) {
  const session = await authenticateWithVerification(request);
  if (!session) return unauthorized();
  const change = parsePasswordChange(await jsonBody(request));
  if (!change) return error("invalid_request", 400);
  if (change.newPassword.length < PASSWORD_MIN_LENGTH) return error("form_password_length_too_short", 422);

  const check = passwordChangeCheck(change, session.firstFactorAgeMinutes);
  if (check === "reverify") return error("reverification_required", 403);
  try {
    if (check === "checkCurrent") {
      try {
        await clerk.users.verifyPassword({ userId: session.userId, password: change.currentPassword! });
      } catch (err) {
        if (isClerkAPIResponseError(err) && err.status === 429) return error("too_many_requests", 429);
        if (isClerkAPIResponseError(err) && err.status < 500) return error("form_password_incorrect", 422);
        throw err;
      }
    }
    await clerk.users.updateUser(session.userId, { password: change.newPassword, signOutOfOtherSessions: true });
    return new Response(null, { status: 204 });
  } catch (err) {
    if (isClerkAPIResponseError(err) && err.status < 500) {
      const code = err.errors[0]?.code ?? "password_rejected";
      return error(code, err.status === 429 ? 429 : 422);
    }
    console.error("Password change failed:", err instanceof Error ? err.message : err);
    return error("server_error", 500);
  }
}
