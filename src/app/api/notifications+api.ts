import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, jsonBody, noStore } from "@/lib/server/http";
import { deleteNotifications, listNotifications, markNotificationsRead } from "@/lib/server/notifications";

/** The notification inbox, newest first, with the unread count (the menu's badge). */
export async function GET(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  return Response.json(await listNotifications(userId), { headers: noStore });
}

/** "Read all": `{ "read": true }` marks every notification read. */
export async function PATCH(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const body = await jsonBody(request);
  if (body?.read !== true) return error("invalid_request", 400);
  await markNotificationsRead(userId);
  return Response.json(await listNotifications(userId), { headers: noStore });
}

/** "Clear all": empties the inbox. */
export async function DELETE(request: Request) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  await deleteNotifications(userId);
  return Response.json({ notifications: [], unread: 0 }, { headers: noStore });
}
