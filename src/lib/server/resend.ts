// Server-only: import from API routes and Inngest functions, never from app screens.
const API_URL = "https://api.resend.com/emails";
const apiKey = process.env.RESEND_API_KEY;
// A sender on a domain verified in Resend (Domains). Until then, Resend's shared test sender only
// delivers to the Resend account's own address: set EMAIL_TEST_RECIPIENT to that address.
const from = process.env.EMAIL_FROM || "Neem <onboarding@resend.dev>";
const replyTo = process.env.EMAIL_REPLY_TO || process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
// Development only: every email goes here instead of to the user. Never set in production.
const testRecipient = process.env.EMAIL_TEST_RECIPIENT;

/** False until RESEND_API_KEY is in .env: emails are then skipped, everything else still works. */
export const emailConfigured = Boolean(apiKey);

export class ResendError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Email = { to: string; subject: string; html: string; text: string; tags?: Record<string, string> };

/**
 * Sends one email. `idempotencyKey` makes a retry (Inngest, a re-delivered webhook) a no-op for
 * 24 hours instead of a second email. Returns the Resend email id.
 */
export async function sendEmail(email: Email, idempotencyKey: string) {
  if (!apiKey) throw new Error("RESEND_API_KEY is not set");
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey.slice(0, 256),
    },
    body: JSON.stringify({
      from,
      to: testRecipient || email.to,
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(replyTo && { reply_to: replyTo }),
      // Tag values allow only ASCII letters, digits, "_" and "-".
      tags: Object.entries(email.tags ?? {}).map(([name, value]) => ({ name, value: value.replace(/[^\w-]/g, "_") })),
    }),
  });
  if (!response.ok) throw new ResendError(response.status, `Resend: ${response.status} ${await response.text()}`);
  return ((await response.json()) as { id: string }).id;
}
