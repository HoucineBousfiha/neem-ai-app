import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { blockPhone } from "@/lib/server/marketplace/order-safety";
import { BLOCK_REASON_MAX, normalizeMoroccanPhone } from "@/shared/marketplace";

/** Stops a number from ordering: `{ phone, reason }`. */
export async function POST(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const body = await jsonBody(request);
  const phone = typeof body?.phone === "string" ? normalizeMoroccanPhone(body.phone) : null;
  const reason = typeof body?.reason === "string" ? body.reason.trim().replace(/\s+/g, " ") : "";
  if (!phone) return error("invalid_phone", 400);
  if (!reason || reason.length > BLOCK_REASON_MAX) return error("invalid_reason", 400);
  return Response.json({ ok: true, ...(await blockPhone(access.adminId, phone, reason)) });
}
