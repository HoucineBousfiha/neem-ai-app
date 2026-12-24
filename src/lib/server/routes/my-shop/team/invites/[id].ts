import { isUuid } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { revokeInvite } from "@/lib/server/marketplace/team";

/** The owner takes back an invitation link not used yet. */
export async function DELETE(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const result = await revokeInvite(userId, id);
  if (result.status !== "ok") return error("not_owner", 403);
  return new Response(null, { status: 204 });
}
