import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { setOfferVisibility } from "@/lib/server/marketplace/admin-data";
import { removeFromPromotion } from "@/lib/server/marketplace/promotions";

/** Hides one shop's offer from buyers, shows it again or takes it out of its promotion: `{ action: "hide" | "show" | "promotion_off", reason }`. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (body?.action !== "hide" && body?.action !== "show" && body?.action !== "promotion_off") return error("invalid_action", 400);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!reason || reason.length > 500) return error("invalid_reason", 400);
  const result = body.action === "promotion_off" ? await removeFromPromotion(access.adminId, id, reason) : await setOfferVisibility(access.adminId, id, body.action, reason);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true });
}
