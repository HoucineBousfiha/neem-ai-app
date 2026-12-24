import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { reviewShop } from "@/lib/server/marketplace/admin-shops";
import { REVIEW_NOTE_MAX } from "@/lib/server/routes/admin/shops/[id]/action";

/**
 * Approves a shop sent for approval, or rejects it: `{ decision: "approved" | "rejected", note? }`
 * (a rejection needs its note, which the owner sees). 409 `not_allowed` when it isn't waiting.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  const decision = body?.decision;
  if (decision !== "approved" && decision !== "rejected") return error("invalid_decision", 400);
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  if (note.length > REVIEW_NOTE_MAX || (decision === "rejected" && !note)) return error("invalid_note", 400);
  const result = await reviewShop(access.adminId, id, decision, note || null);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true, repeat: result.repeat });
}
