import { isClerkAPIResponseError } from "@clerk/expo";
import * as Sentry from "@sentry/react-native";

import type { Translation } from "@/i18n/locales/en";

type AuthErrorKey = keyof Translation["authErrors"];

/** Mirrors Clerk Dashboard → User & authentication → Password → minimum length. Keep the two in sync. */
export const PASSWORD_MIN_LENGTH = 8;

// Clerk's messages are English only, so known error codes map to our own translated strings.
const MESSAGES: Record<string, AuthErrorKey> = {
  form_identifier_not_found: "accountNotFound",
  form_identifier_exists: "emailTaken",
  form_password_incorrect: "incorrectPassword",
  form_param_format_invalid: "invalidEmail",
  form_identifier_invalid: "invalidEmail",
  form_password_length_too_short: "passwordTooShort",
  form_password_validation_failed: "passwordTooShort",
  form_password_pwned: "passwordPwned",
  form_code_incorrect: "incorrectCode",
  verification_failed: "incorrectCode",
  verification_expired: "expiredCode",
  strategy_for_user_invalid: "socialAccount",
  too_many_requests: "tooManyRequests",
  // From the app's own password route (Change password), which passes Clerk's codes on.
  form_password_not_strong_enough: "passwordTooShort",
  reverification_required: "reverifyAgain",
};

/** The first Clerk error code in a failed call, e.g. "form_identifier_not_found". */
export function clerkErrorCode(error: unknown): string | undefined {
  if (isClerkAPIResponseError(error)) return error.errors[0]?.code;
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") return error.code;
  return undefined;
}

/** i18n key for a failed Clerk call, ready for t(). Pass `{ min: PASSWORD_MIN_LENGTH }` as options. */
export function authErrorMessageKey(error: unknown): `authErrors.${AuthErrorKey}` {
  const code = clerkErrorCode(error);
  const key = code && MESSAGES[code];
  // An error with no translated message: report its code, so the next one can get its own message.
  if (!key && error) Sentry.captureException(error, { tags: { auth: "unmapped_error", clerk_code: code ?? "none" } });
  return `authErrors.${key || "generic"}`;
}
