import { error, noStore } from "@/lib/server/http";
import { type InvitePreview, invitePreview } from "@/lib/server/marketplace/team";
import { RATE_LIMITS, withRateLimit } from "@/lib/server/public-access";
import { isInviteToken } from "@/shared/marketplace";

export type InvitePreviewResponse = InvitePreview;

/** What an invitation link opens to (the shop, and whether the link still works). Public, rate-limited. */
export async function GET(request: Request, params: Record<string, string>) {
  return withRateLimit(request, RATE_LIMITS.inviteLookup, async () => {
    const token = params.token ?? "";
    if (!isInviteToken(token)) return error("not_found", 404);
    const preview = await invitePreview(token);
    if (!preview) return error("not_found", 404);
    return Response.json(preview satisfies InvitePreviewResponse, { headers: { ...noStore, "Referrer-Policy": "no-referrer" } });
  });
}
