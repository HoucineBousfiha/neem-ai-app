import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { actOnShop, isShopAction } from "@/lib/server/marketplace/admin-shops";

export const REVIEW_NOTE_MAX = 500;

/**
 * An enforcement step on a shop: `{ action: "warn" | "hide_listings" | "restore_listings" |
 * "suspend" | "reinstate", reason }`. The reason (required) goes in the shop's record.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (!isShopAction(body?.action)) return error("invalid_action", 400);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!reason || reason.length > REVIEW_NOTE_MAX) return error("invalid_reason", 400);
  const result = await actOnShop(access.adminId, id, body.action, reason);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true, repeat: result.repeat });
}
