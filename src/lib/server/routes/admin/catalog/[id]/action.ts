import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { setCatalogVisibility } from "@/lib/server/marketplace/admin-catalog";
import { REVIEW_NOTE_MAX } from "@/lib/server/routes/admin/shops/[id]/action";

/** Hides a published product from buyers or shows a hidden one again: `{ action: "hide" | "show", reason }`. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  const action = body?.action;
  if (action !== "hide" && action !== "show") return error("invalid_action", 400);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!reason || reason.length > REVIEW_NOTE_MAX) return error("invalid_reason", 400);
  const result = await setCatalogVisibility(access.adminId, id, action, reason);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true, repeat: result.repeat });
}
