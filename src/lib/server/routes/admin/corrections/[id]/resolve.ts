import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { resolveCorrection } from "@/lib/server/marketplace/corrections";
import { REVIEW_NOTE_MAX } from "@/lib/server/routes/admin/shops/[id]/action";

/**
 * Applies a shop's suggested correction, `{ action: "apply" }`, or dismisses it with a note the shop
 * sees, `{ action: "dismiss", note }`. 409 `name_taken` (with the slug) or `not_allowed`.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  let result;
  if (body?.action === "apply") result = await resolveCorrection(access.adminId, id, { action: "apply" });
  else if (body?.action === "dismiss") {
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (!note || note.length > REVIEW_NOTE_MAX) return error("invalid_note", 400);
    result = await resolveCorrection(access.adminId, id, { action: "dismiss", note });
  } else return error("invalid_action", 400);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  if (result.status === "name_taken") return Response.json({ error: "name_taken", slug: result.slug }, { status: 409 });
  return Response.json({ ok: true, repeat: result.repeat });
}
