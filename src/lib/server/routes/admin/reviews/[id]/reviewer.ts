import { isUuid } from "@/lib/routine-schedule";
import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { blockReviewer, unblockReviewer } from "@/lib/server/marketplace/review-blocks";
import { REVIEW_NOTE_MAX } from "@/lib/server/routes/admin/shops/[id]/action";

/** Stops the person who wrote this review from writing any, or lets them again: `{ action: "block" | "unblock", reason, hideAll? }`. */
export async function POST(request: Request, params: Record<string, string>) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const id = params.id ?? "";
  if (!isUuid(id)) return error("not_found", 404);
  const body = await jsonBody(request);
  const action = body?.action;
  if (action !== "block" && action !== "unblock") return error("invalid_action", 400);
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!reason || reason.length > REVIEW_NOTE_MAX) return error("invalid_reason", 400);
  if (action === "unblock") return (await unblockReviewer(access.adminId, id, reason)) ? Response.json({ ok: true }) : error("not_found", 404);
  const result = await blockReviewer(access.adminId, id, reason, body?.hideAll === true);
  return result ? Response.json({ ok: true, ...result }) : error("not_found", 404);
}
