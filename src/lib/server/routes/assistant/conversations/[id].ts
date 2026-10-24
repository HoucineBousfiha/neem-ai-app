import { isUuid } from "@/lib/routine-schedule";
import { deleteSavedConversation, savedConversation } from "@/lib/server/assistant";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { hasPlus } from "@/lib/server/entitlements";
import { error, noStore } from "@/lib/server/http";

/** One saved conversation with its messages; someone else's looks exactly like a missing one. */
export async function GET(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);
  const conversation = isUuid(id) ? await savedConversation(userId, id) : null;
  if (!conversation) return error("not_found", 404);
  return Response.json(conversation, { headers: noStore });
}

/** Removes a saved conversation for good. Safe to repeat. */
export async function DELETE(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  if (!(await hasPlus(userId))) return error("plus_required", 402);
  if (isUuid(id)) await deleteSavedConversation(userId, id);
  return new Response(null, { status: 204 });
}
