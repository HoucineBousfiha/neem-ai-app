import { inngest, pushDeviceRegisterRequested, pushDeviceUnregisterRequested } from "@/inngest/client";
import { parseDeviceRequest } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";

/**
 * This device's Firebase Cloud Messaging token, app language and time zone, for routine reminders.
 * Queued through Inngest (sync-push-device); the app sends it again after each sign-in, token
 * refresh and language change, so a lost request heals itself.
 */
export async function POST(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const device = parseDeviceRequest(await request.json().catch(() => null));
  if (!device) return Response.json({ error: "invalid_device" }, { status: 400 });

  await inngest.send(pushDeviceRegisterRequested.create({ userId, ...device }));
  return Response.json({ status: "queued" }, { status: 202 });
}

/** Signing out: this device stops receiving the user's reminders. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (typeof body?.token !== "string" || body.token.length === 0 || body.token.length > 4096) {
    return Response.json({ error: "invalid_device" }, { status: 400 });
  }

  await inngest.send(pushDeviceUnregisterRequested.create({ userId, token: body.token }));
  return Response.json({ status: "queued" }, { status: 202 });
}
