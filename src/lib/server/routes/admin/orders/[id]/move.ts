import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { moveOrder } from "@/lib/server/marketplace/admin-data";
import { announceMove } from "@/lib/server/marketplace/order-moved";
import { isOrderStatus } from "@/shared/marketplace";

/** Moves an order for its shop or buyer: `{ to, note }`. The note is kept in the order's history. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  if (!isOrderStatus(body?.to)) return error("invalid_status", 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";
  if ((body.to === "cancelled" || body.to === "rejected") && !note) return error("invalid_note", 400);
  const result = await moveOrder(access.adminId, id, body.to, note || null);
  if (result.status === "not_found") return error("not_found", 404);
  if (result.status === "not_allowed") return error("not_allowed", 409);
  if (result.status === "done" && !result.repeat && result.number) await announceMove(result.number, body.to, "admin");
  return Response.json({ ok: true });
}
