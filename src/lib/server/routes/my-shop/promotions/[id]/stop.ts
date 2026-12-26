import { isUuid } from "@/lib/routine-schedule";
import { authenticate, unauthorized } from "@/lib/server/clerk";
import { error } from "@/lib/server/http";
import { stopPromotion } from "@/lib/server/marketplace/promotions";

/** Ends a promotion now, or cancels one still to come. Idempotent. */
export async function POST(request: Request, params: Record<string, string>) {
  const userId = await authenticate(request);
  if (!userId) return unauthorized();
  const id = params.id ?? "";
  if (!isUuid(id) || !(await stopPromotion(userId, id))) return error("not_found", 404);
  return Response.json({ ok: true });
}
