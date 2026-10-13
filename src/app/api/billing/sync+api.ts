import { billingSyncRequested, inngest } from "@/inngest/client";
import { authenticate, unauthorized } from "@/lib/server/clerk";

const REASONS = ["purchase", "restore", "heal"] as const;

/**
 * Called by the app right after a purchase or restore, before RevenueCat's webhook arrives. Queues
 * a re-read of the signed-in user's Plus status (Inngest sync-entitlement); the app's claim is never
 * trusted. The app polls /api/me for the result.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
  const reason = REASONS.find((r) => r === body.reason) ?? "heal";

  await inngest.send(billingSyncRequested.create({ appUserIds: [userId], reason }));
  return Response.json({ status: "queued" }, { status: 202 });
}
