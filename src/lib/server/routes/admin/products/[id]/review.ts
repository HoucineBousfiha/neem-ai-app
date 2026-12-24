import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { reviewProduct } from "@/lib/server/marketplace/admin-products";
import { REVIEW_NOTE_MAX } from "@/lib/server/routes/admin/shops/[id]/action";

/**
 * Publishes a new product, `{ decision: "published", simulation: "eligible" | "ineligible" }`, or
 * sends it back, `{ decision: "rejected", note }` (the shop sees the note). 409 `not_allowed` when
 * it isn't waiting for review.
 */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  let result;
  if (body?.decision === "published") {
    const simulation = body.simulation;
    if (simulation !== "eligible" && simulation !== "ineligible") return error("invalid_simulation", 400);
    result = await reviewProduct(access.adminId, id, { status: "published", simulation });
  } else if (body?.decision === "rejected") {
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (!note || note.length > REVIEW_NOTE_MAX) return error("invalid_note", 400);
    result = await reviewProduct(access.adminId, id, { status: "rejected", note });
  } else return error("invalid_decision", 400);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  return Response.json({ ok: true, repeat: result.repeat });
}
