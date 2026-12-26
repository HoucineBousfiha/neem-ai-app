import { requireAdmin } from "@/lib/server/admin";
import { error, jsonBody } from "@/lib/server/http";
import { unblockPhone } from "@/lib/server/marketplace/order-safety";
import { normalizeMoroccanPhone } from "@/shared/marketplace";

/** Lets a number order again: `{ phone }`. */
export async function POST(request: Request) {
  const access = await requireAdmin(request);
  if ("response" in access) return access.response;
  const body = await jsonBody(request);
  const phone = typeof body?.phone === "string" ? normalizeMoroccanPhone(body.phone) : null;
  if (!phone) return error("invalid_phone", 400);
  return Response.json({ ok: true, ...(await unblockPhone(access.adminId, phone)) });
}
