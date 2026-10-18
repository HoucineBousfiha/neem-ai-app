import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error, noStore } from "@/lib/server/http";
import { confirmSkinProfile } from "@/lib/server/skin-profiles";

/** "Scan a product": the user accepts the profile; simulations start from it. Idempotent. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();

  const profile = await confirmSkinProfile(userId, id);
  if (!profile) return error("not_found", 404);
  return Response.json(profile, { headers: noStore });
}
