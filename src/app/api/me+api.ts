import { inngest, userDeleteRequested, userSyncRequested } from "@/inngest/client";
import { authenticate, unauthorized } from "@/lib/server/clerk";

const LOCALES = ["en", "fr", "ar"];

/** Called by the app after sign-in: queue a Clerk → Neon sync with the user's app language. */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { locale?: unknown };
  const locale = typeof body.locale === "string" && LOCALES.includes(body.locale) ? body.locale : undefined;

  await inngest.send(userSyncRequested.create({ userId, locale }));
  return Response.json({ status: "queued" }, { status: 202 });
}

/** "Delete account": Inngest removes the user from Neon and Clerk, which also ends every session. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  // One deletion per user, however many times the button is tapped.
  await inngest.send(userDeleteRequested.create({ userId }, { id: `delete-${userId}` }));
  return Response.json({ status: "queued" }, { status: 202 });
}
