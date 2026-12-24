import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { acceptInvite } from "@/lib/server/marketplace/team";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";
import { isInviteToken } from "@/shared/marketplace";

export type AcceptInviteResponse = { shopName: string; repeat: boolean };

/**
 * The signed-in account joins the shop's team as staff. 404 for an unknown link; 409 `invite_used`,
 * `invite_expired`, `has_shop` (the account already runs or works for a shop) or `team_full`.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  return withRateLimit(request, RATE_LIMITS.inviteLookup, async () => {
    const token = params.token ?? "";
    if (!isInviteToken(token)) return error("not_found", 404);
    const result = await acceptInvite(userId, token);
    if (result.status === "joined") return Response.json({ shopName: result.shopName, repeat: result.repeat } satisfies AcceptInviteResponse);
    if (result.status === "not_found") return error("not_found", 404);
    return error(result.status === "used" ? "invite_used" : result.status === "expired" ? "invite_expired" : result.status === "full" ? "team_full" : "has_shop", 409);
  });
}
