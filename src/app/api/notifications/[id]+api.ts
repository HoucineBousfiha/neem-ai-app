import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody } from "@/lib/server/http";
import { deleteNotifications, markNotificationsRead } from "@/lib/server/notifications";

/** Marks one notification read (`{ "read": true }`). Someone else's is simply left alone. */
export async function PATCH(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  if (body?.read !== true) return error("invalid_request", 400);
  await markNotificationsRead(userId, id);
  return new Response(null, { status: 204 });
}

/** Deletes one notification. Safe to repeat. */
export async function DELETE(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  await deleteNotifications(userId, id);
  return new Response(null, { status: 204 });
}
