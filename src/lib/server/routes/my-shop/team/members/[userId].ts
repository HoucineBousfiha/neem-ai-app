import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { removeMember } from "@/lib/server/marketplace/team";

/** The owner removes a staff member, or staff leave the shop (their own id). The owner can't leave. */
export async function DELETE(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const memberId = params.userId ?? "";
  if (!/^user_[A-Za-z0-9]{1,64}$/.test(memberId)) return error("not_found", 404);
  const result = await removeMember(userId, memberId);
  if (result.status !== "ok") return error("not_owner", 403);
  return new Response(null, { status: 204 });
}
